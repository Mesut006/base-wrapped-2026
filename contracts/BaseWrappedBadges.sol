// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

/// @title Base Wrapped 2026 rozetleri
/// @notice Cüzdanın 2026 yılı Base aktivitesine göre kazanılan, devredilemeyen (soulbound) ERC-1155 rozetler.
/// @dev Uygunluk zincir dışında hesaplanır; sunucu (signer) EIP-712 ile imzalar, kontrat imzayı doğrulayıp mint eder.
///      İmza her zaman msg.sender için geçerlidir, böylece başkası sizin imzanızla mint edemez.
contract BaseWrappedBadges is ERC1155, Ownable2Step, EIP712 {
    using Strings for uint256;

    bytes32 public constant CLAIM_TYPEHASH =
        keccak256("Claim(address to,uint256[] badgeIds,uint256 deadline)");

    /// @notice Desteklenen en büyük rozet id'si (id'ler 1..maxBadgeId)
    uint256 public maxBadgeId;
    /// @notice Claim işlemi başına alınan ücret (wei). 0 = ücretsiz, sadece gas.
    uint256 public mintPrice;
    /// @notice Uygunluk imzalarını atan sunucu adresi
    address public signer;
    /// @notice Claim'ler açık mı
    bool public claimsOpen = true;

    string public name = "Base Wrapped 2026";
    string public symbol = "WRAP26";

    string private _baseURI;

    mapping(address => mapping(uint256 => bool)) public claimed;

    event Claimed(address indexed account, uint256[] badgeIds);
    event SignerUpdated(address signer);
    event MintPriceUpdated(uint256 price);
    event MaxBadgeIdUpdated(uint256 maxBadgeId);
    event ClaimsOpenUpdated(bool open);
    event BaseURIUpdated(string baseURI);

    error Soulbound();
    error ClaimsClosed();
    error SignatureExpired();
    error InvalidSignature();
    error InvalidBadge(uint256 badgeId);
    error NothingToClaim();
    error WrongPayment(uint256 sent, uint256 expected);
    error ZeroAddress();
    error WithdrawFailed();

    constructor(address initialOwner, address initialSigner, string memory baseURI_, uint256 maxBadgeId_)
        ERC1155("")
        Ownable(initialOwner)
        EIP712("BaseWrapped", "1")
    {
        if (initialSigner == address(0)) revert ZeroAddress();
        signer = initialSigner;
        _baseURI = baseURI_;
        maxBadgeId = maxBadgeId_;
    }

    // ---------------------------------------------------------------------
    // Claim
    // ---------------------------------------------------------------------

    /// @notice İmzalanmış rozetleri mint eder. Daha önce alınmış rozetler atlanır.
    function claim(uint256[] calldata badgeIds, uint256 deadline, bytes calldata signature) external payable {
        if (!claimsOpen) revert ClaimsClosed();
        if (block.timestamp > deadline) revert SignatureExpired();
        if (msg.value != mintPrice) revert WrongPayment(msg.value, mintPrice);

        bytes32 digest = claimDigest(msg.sender, badgeIds, deadline);
        if (ECDSA.recover(digest, signature) != signer) revert InvalidSignature();

        uint256 len = badgeIds.length;
        uint256[] memory ids = new uint256[](len);
        uint256[] memory amounts = new uint256[](len);
        uint256 count;
        for (uint256 i; i < len; ++i) {
            uint256 id = badgeIds[i];
            if (id == 0 || id > maxBadgeId) revert InvalidBadge(id);
            if (claimed[msg.sender][id]) continue;
            claimed[msg.sender][id] = true;
            ids[count] = id;
            amounts[count] = 1;
            ++count;
        }
        if (count == 0) revert NothingToClaim();

        // Dizileri gerçek uzunluğa kısalt
        assembly {
            mstore(ids, count)
            mstore(amounts, count)
        }

        _mintBatch(msg.sender, ids, amounts, "");
        emit Claimed(msg.sender, ids);
    }

    /// @notice Sunucunun imzalaması gereken EIP-712 özeti
    function claimDigest(address to, uint256[] calldata badgeIds, uint256 deadline) public view returns (bytes32) {
        return _hashTypedDataV4(
            keccak256(abi.encode(CLAIM_TYPEHASH, to, keccak256(abi.encodePacked(badgeIds)), deadline))
        );
    }

    // ---------------------------------------------------------------------
    // Soulbound: sadece mint'e izin ver
    // ---------------------------------------------------------------------

    function _update(address from, address to, uint256[] memory ids, uint256[] memory values) internal override {
        if (from != address(0)) revert Soulbound();
        super._update(from, to, ids, values);
    }

    function setApprovalForAll(address, bool) public pure override {
        revert Soulbound();
    }

    // ---------------------------------------------------------------------
    // Metadata
    // ---------------------------------------------------------------------

    function uri(uint256 id) public view override returns (string memory) {
        return string.concat(_baseURI, id.toString(), ".json");
    }

    // ---------------------------------------------------------------------
    // Admin
    // ---------------------------------------------------------------------

    function setSigner(address newSigner) external onlyOwner {
        if (newSigner == address(0)) revert ZeroAddress();
        signer = newSigner;
        emit SignerUpdated(newSigner);
    }

    function setMintPrice(uint256 price) external onlyOwner {
        mintPrice = price;
        emit MintPriceUpdated(price);
    }

    function setMaxBadgeId(uint256 newMax) external onlyOwner {
        maxBadgeId = newMax;
        emit MaxBadgeIdUpdated(newMax);
    }

    function setClaimsOpen(bool open) external onlyOwner {
        claimsOpen = open;
        emit ClaimsOpenUpdated(open);
    }

    function setBaseURI(string calldata baseURI_) external onlyOwner {
        _baseURI = baseURI_;
        emit BaseURIUpdated(baseURI_);
    }

    function withdraw(address payable to) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();
        (bool ok,) = to.call{value: address(this).balance}("");
        if (!ok) revert WithdrawFailed();
    }
}
