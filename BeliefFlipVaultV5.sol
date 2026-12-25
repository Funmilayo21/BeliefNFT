// SPDX-License-Identifier: MIT
pragma solidity >=0.8.0 <0.9.0;

/**
 * BELIEF — FlipVault v5 (NFT flip with NFT win + points outcomes + swap treasury).
 *
 * Drop-in upgrade of FlipVault v4. flipMixed(uint256) rolls ONE weighted
 * outcome:
 *   - lose      : the NFT goes to the vault owner (treasury).
 *   - nft win   : the player receives a random NFT from the vault reserve
 *                 and their own NFT goes into the reserve.
 *   - points win: the player keeps their NFT and earns 3, 6, 9, 12 or 15 pts
 *                 (recorded off-chain by the BELIEF backend from the event).
 * If the reserve is empty an nft-win roll falls back to a lose.
 *
 * Weights are stored on-chain in basis points and must sum to 10000:
 *   [lose, nftWin, 3pts, 6pts, 9pts, 12pts, 15pts]
 * Defaults: lose 55%, nftWin 5%, 3pts 15%, 6pts 12%, 9pts 8%, 12pts 3%, 15pts 2%.
 *
 * v4 functions (flip, flipPoints, pointsWeights, setPointsWeights) and all swap
 * functions are kept for backwards compatibility.
 */
interface IERC721 {
    function transferFrom(address from, address to, uint256 tokenId) external;
    function ownerOf(uint256 tokenId) external view returns (address);
}

contract BeliefFlipVaultV5 {
    IERC721 public immutable belief;
    address public owner;

    uint256[] private _reserve;
    mapping(uint256 => bool) public inReserve;

    // [lose, nftWin, 3pts, 6pts, 9pts, 12pts, 15pts] in basis points (sum = 10000)
    uint16[7] public flipWeights;

    event Deposited(uint256[] tokenIds);
    event Withdrawn(uint256[] tokenIds);
    event FlipResult(address indexed player, uint256 indexed tokenId, bool won, uint256 payoutTokenId);
    event FlipPointsResult(address indexed player, uint256 indexed tokenId, uint8 points, bool lost);
    // outcome: 0 = lose, 1 = nft win, 2 = points win
    event FlipMixedResult(address indexed player, uint256 indexed tokenId, uint8 outcome, uint8 points, uint256 payoutTokenId);
    event Swapped(address indexed player, uint256 giveTokenId, uint256 wantTokenId);
    event SwapExact(address indexed player, uint256[] giveTokenIds, uint256[] wantTokenIds);
    event PointsWeightsUpdated(uint16[6] weights);
    event FlipWeightsUpdated(uint16[7] weights);

    constructor(address nftContract) {
        require(nftContract != address(0), "nft=0");
        belief = IERC721(nftContract);
        owner = msg.sender;
        flipWeights = [5500, 500, 1500, 1200, 800, 300, 200];
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    /// Set mixed flip weights in basis points (must sum to 10000).
    /// Order: lose, nftWin, 3pts, 6pts, 9pts, 12pts, 15pts.
    function setFlipWeights(uint16 lose, uint16 nftWin, uint16 p3, uint16 p6, uint16 p9, uint16 p12, uint16 p15) external onlyOwner {
        uint256 total = uint256(lose) + uint256(nftWin) + uint256(p3) + uint256(p6) + uint256(p9) + uint256(p12) + uint256(p15);
        require(total == 10000, "weights != 10000");
        require(lose > 0, "lose=0");
        flipWeights = [lose, nftWin, p3, p6, p9, p12, p15];
        emit FlipWeightsUpdated(flipWeights);
    }

    /// Current mixed weights [lose, nftWin, 3pts, 6pts, 9pts, 12pts, 15pts] in bps.
    function getFlipWeights() external view returns (uint16[7] memory) {
        return flipWeights;
    }

    /// v4-compatible: points weights [lose, 3pts, 6pts, 9pts, 12pts, 15pts] (lose includes nft-win slice).
    function pointsWeights() external view returns (uint16[6] memory) {
        uint16[7] memory w = flipWeights;
        return [uint16(uint256(w[0]) + uint256(w[1])), w[2], w[3], w[4], w[5], w[6]];
    }

    /// v4-compatible: set points weights (nft-win slice set to 0).
    function setPointsWeights(uint16 lose, uint16 p3, uint16 p6, uint16 p9, uint16 p12, uint16 p15) external onlyOwner {
        uint256 total = uint256(lose) + uint256(p3) + uint256(p6) + uint256(p9) + uint256(p12) + uint256(p15);
        require(total == 10000, "weights != 10000");
        require(lose > 0, "lose=0");
        flipWeights = [lose, 0, p3, p6, p9, p12, p15];
        emit FlipWeightsUpdated(flipWeights);
    }

    function deposit(uint256[] calldata tokenIds) external onlyOwner {
        require(tokenIds.length > 0, "no ids");
        for (uint256 i = 0; i < tokenIds.length; i++) {
            uint256 id = tokenIds[i];
            require(belief.ownerOf(id) == msg.sender, "not owner");
            require(!inReserve[id], "already in reserve");
            inReserve[id] = true;
            _reserve.push(id);
            belief.transferFrom(msg.sender, address(this), id);
        }
        emit Deposited(tokenIds);
    }

    function withdraw(uint256[] calldata tokenIds) external onlyOwner {
        require(tokenIds.length > 0, "no ids");
        for (uint256 i = 0; i < tokenIds.length; i++) {
            uint256 id = tokenIds[i];
            require(inReserve[id], "not in reserve");
            inReserve[id] = false;
            _removeReserve(id);
            belief.transferFrom(address(this), msg.sender, id);
        }
        emit Withdrawn(tokenIds);
    }

    function rescue(uint256[] calldata tokenIds) external onlyOwner {
        require(tokenIds.length > 0, "no ids");
        for (uint256 i = 0; i < tokenIds.length; i++) {
            uint256 id = tokenIds[i];
            require(belief.ownerOf(id) == address(this), "not held here");
            require(!inReserve[id], "in reserve - use withdraw");
            belief.transferFrom(address(this), msg.sender, id);
        }
    }

    /// Classic NFT flip: 5% win (vault NFT payout), 95% lose (NFT to owner).
    function flip(uint256 tokenId) external {
        require(_reserve.length > 0, "treasury empty");
        require(belief.ownerOf(tokenId) == msg.sender, "not owner");
        require(!inReserve[tokenId], "token is in reserve");
        uint256 rnd = uint256(keccak256(abi.encodePacked(block.prevrandao, block.timestamp, block.number, msg.sender, tokenId)));
        bool won = (rnd % 20 == 0);
        uint256 payoutId = 0;
        if (won) {
            uint256 idx = uint256(keccak256(abi.encodePacked(rnd, _reserve.length, msg.sender))) % _reserve.length;
            payoutId = _reserve[idx];
            _reserve[idx] = _reserve[_reserve.length - 1];
            _reserve.pop();
            inReserve[payoutId] = false;
            inReserve[tokenId] = true;
            _reserve.push(tokenId);
            belief.transferFrom(msg.sender, address(this), tokenId);
            belief.transferFrom(address(this), msg.sender, payoutId);
        } else {
            belief.transferFrom(msg.sender, owner, tokenId);
        }
        emit FlipResult(msg.sender, tokenId, won, payoutId);
    }

    /// Mixed flip: lose, NFT win (from reserve) or points win (3/6/9/12/15).
    function flipMixed(uint256 tokenId) external {
        require(belief.ownerOf(tokenId) == msg.sender, "not owner");
        require(!inReserve[tokenId], "token is in reserve");
        uint256 rnd = uint256(keccak256(abi.encodePacked(block.prevrandao, block.timestamp, block.number, msg.sender, tokenId, "mixed")));
        uint256 roll = rnd % 10000;
        uint16[7] memory w = flipWeights;
        uint8 outcome = 0; // 0 lose, 1 nft win, 2 points
        uint8 points = 0;
        uint256 payoutId = 0;
        uint256 acc = uint256(w[0]);
        if (roll < acc) {
            outcome = 0;
        } else {
            acc += uint256(w[1]);
            if (roll < acc) {
                outcome = 1;
            } else {
                for (uint256 i = 2; i < 7; i++) {
                    acc += uint256(w[i]);
                    if (roll < acc) {
                        points = uint8((i - 1) * 3);
                        outcome = 2;
                        break;
                    }
                }
                if (outcome == 0) outcome = 0; // safety: remainder goes to lose
            }
        }
        if (outcome == 1 && _reserve.length == 0) {
            outcome = 0; // reserve empty: an nft-win roll falls back to a lose
        }
        if (outcome == 0) {
            belief.transferFrom(msg.sender, owner, tokenId);
        } else if (outcome == 1) {
            uint256 idx = uint256(keccak256(abi.encodePacked(rnd, _reserve.length, msg.sender))) % _reserve.length;
            payoutId = _reserve[idx];
            _reserve[idx] = _reserve[_reserve.length - 1];
            _reserve.pop();
            inReserve[payoutId] = false;
            inReserve[tokenId] = true;
            _reserve.push(tokenId);
            belief.transferFrom(msg.sender, address(this), tokenId);
            belief.transferFrom(address(this), msg.sender, payoutId);
        }
        // outcome == 2 (points): the NFT is never transferred — it stays in the player's wallet.
        emit FlipMixedResult(msg.sender, tokenId, outcome, points, payoutId);
    }

    /// v4 points flip: NFT either goes to owner (lose) or stays with the player
    /// and earns 3/6/9/12/15 points. The nft-win slice is treated as lose here.
    function flipPoints(uint256 tokenId) external {
        require(belief.ownerOf(tokenId) == msg.sender, "not owner");
        require(!inReserve[tokenId], "token is in reserve");
        uint256 rnd = uint256(keccak256(abi.encodePacked(block.prevrandao, block.timestamp, block.number, msg.sender, tokenId, "points")));
        uint256 roll = rnd % 10000;
        uint16[7] memory w = flipWeights;
        uint8 points = 0;
        bool lost = false;
        uint256 acc = uint256(w[0]) + uint256(w[1]);
        if (roll < acc) {
            lost = true;
        } else {
            for (uint256 i = 2; i < 7; i++) {
                acc += uint256(w[i]);
                if (roll < acc) {
                    points = uint8((i - 1) * 3);
                    break;
                }
            }
            if (points == 0) lost = true;
        }
        if (lost) {
            belief.transferFrom(msg.sender, owner, tokenId);
        }
        emit FlipPointsResult(msg.sender, tokenId, points, lost);
    }

    function swap(uint256 giveTokenId, uint256 wantTokenId) external {
        require(giveTokenId != wantTokenId, "same token");
        require(inReserve[wantTokenId], "want not in reserve");
        require(belief.ownerOf(giveTokenId) == msg.sender, "not owner");
        require(!inReserve[giveTokenId], "give in reserve");
        inReserve[wantTokenId] = false;
        _removeReserve(wantTokenId);
        inReserve[giveTokenId] = true;
        _reserve.push(giveTokenId);
        belief.transferFrom(msg.sender, address(this), giveTokenId);
        belief.transferFrom(address(this), msg.sender, wantTokenId);
        emit Swapped(msg.sender, giveTokenId, wantTokenId);
    }

    function swapMany(uint256[] calldata giveTokenIds, uint256 wantTokenId) external {
        require(giveTokenIds.length > 0, "no ids");
        require(inReserve[wantTokenId], "want not in reserve");
        inReserve[wantTokenId] = false;
        _removeReserve(wantTokenId);
        for (uint256 i = 0; i < giveTokenIds.length; i++) {
            uint256 id = giveTokenIds[i];
            require(id != wantTokenId, "same token");
            require(belief.ownerOf(id) == msg.sender, "not owner");
            require(!inReserve[id], "give in reserve");
            inReserve[id] = true;
            _reserve.push(id);
            belief.transferFrom(msg.sender, address(this), id);
        }
        belief.transferFrom(address(this), msg.sender, wantTokenId);
        emit Swapped(msg.sender, giveTokenIds[0], wantTokenId);
    }

    /// Automatic multi-in / multi-out swap: player gives giveTokenIds and receives wantTokenIds
    /// from the reserve in one atomic transaction.
    function swapExact(uint256[] calldata giveTokenIds, uint256[] calldata wantTokenIds) external {
        require(giveTokenIds.length > 0, "no give");
        require(wantTokenIds.length > 0, "no want");
        for (uint256 i = 0; i < wantTokenIds.length; i++) {
            uint256 wid = wantTokenIds[i];
            require(inReserve[wid], "want not in reserve");
            inReserve[wid] = false;
            _removeReserve(wid);
        }
        for (uint256 i = 0; i < giveTokenIds.length; i++) {
            uint256 gid = giveTokenIds[i];
            require(!inReserve[gid], "give in reserve");
            require(belief.ownerOf(gid) == msg.sender, "not owner");
            inReserve[gid] = true;
            _reserve.push(gid);
            belief.transferFrom(msg.sender, address(this), gid);
        }
        for (uint256 i = 0; i < wantTokenIds.length; i++) {
            belief.transferFrom(address(this), msg.sender, wantTokenIds[i]);
        }
        emit SwapExact(msg.sender, giveTokenIds, wantTokenIds);
    }

    function reserveIds() external view returns (uint256[] memory) {
        return _reserve;
    }

    function reserveCount() external view returns (uint256) {
        return _reserve.length;
    }

    function _removeReserve(uint256 id) private {
        for (uint256 i = 0; i < _reserve.length; i++) {
            if (_reserve[i] == id) {
                _reserve[i] = _reserve[_reserve.length - 1];
                _reserve.pop();
                return;
            }
        }
        revert("not found");
    }

    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return 0x150b7a02;
    }
}
