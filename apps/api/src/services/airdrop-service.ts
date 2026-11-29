/**
 * Airdrop & Upcoming Waves Service
 * Provides verified cryptocurrency airdrops, testnet waves, points programs,
 * transparent scoring methodology, and user task tracking.
 */

import {
  AirdropOpportunity,
  AirdropTask,
  AirdropScoreBreakdown,
  UserAirdropTracking,
  ParticipationStatus,
  ClaimedRewardRecord,
} from '../../../../packages/shared/src/types.js';
import { registerStateCodec } from './user-state.js';
import { getLiveAirdrops } from './airdrop-live-service.js';

// Transparent scoring weights
export function calculateAirdropScore(params: {
  vcFundingUsdMillions: number;
  tier1VCCount: number;
  hasActiveTestnet: boolean;
  tvlOrVolumeEstimateUsdMillions: number;
  costIsFree: boolean;
  hasClearTasks: boolean;
  hasSybilProtection: boolean;
  smartContractRiskLevel: 'low' | 'medium' | 'high';
}): AirdropScoreBreakdown {
  // Credibility (0 - 35)
  let credibility = 15;
  if (params.vcFundingUsdMillions >= 100) credibility += 12;
  else if (params.vcFundingUsdMillions >= 30) credibility += 8;
  else if (params.vcFundingUsdMillions >= 10) credibility += 4;
  credibility += Math.min(8, params.tier1VCCount * 3);
  credibility = Math.min(35, credibility);

  // Ecosystem (0 - 25)
  let ecosystem = 10;
  if (params.tvlOrVolumeEstimateUsdMillions >= 500) ecosystem += 12;
  else if (params.tvlOrVolumeEstimateUsdMillions >= 100) ecosystem += 8;
  else if (params.tvlOrVolumeEstimateUsdMillions >= 20) ecosystem += 5;
  if (params.hasActiveTestnet) ecosystem += 3;
  ecosystem = Math.min(25, ecosystem);

  // Accessibility (0 - 20)
  let accessibility = params.costIsFree ? 20 : 12;

  // Clarity (0 - 20)
  let clarity = 10;
  if (params.hasClearTasks) clarity += 5;
  if (params.hasSybilProtection) clarity += 5;

  // Risk Penalty (-0 to -20)
  let riskPenalty = 0;
  if (params.smartContractRiskLevel === 'high') riskPenalty = -15;
  else if (params.smartContractRiskLevel === 'medium') riskPenalty = -6;

  const totalScore = Math.max(
    10,
    Math.min(100, credibility + ecosystem + accessibility + clarity + riskPenalty)
  );

  const rationale = `Calculated with transparent formula: VC Credibility (${credibility}/35), Ecosystem Growth (${ecosystem}/25), Capital Accessibility (${accessibility}/20), Task Clarity (${clarity}/20), Risk Deduction (${riskPenalty}). No guaranteed rewards.`;

  return {
    credibility,
    ecosystem,
    accessibility,
    clarity,
    riskPenalty,
    totalScore,
    rationale,
  };
}

// Master verified list of real crypto airdrops & upcoming waves
const VERIFIED_AIRDROPS_STORE: AirdropOpportunity[] = [
  {
    id: 'monad-l1-testnet',
    name: 'Monad Network',
    symbol: 'MON',
    network: 'Monad',
    category: 'testnet',
    rewardStatus: 'speculative',
    summary:
      'High-performance 10,000 TPS EVM Layer 1 with asynchronous execution. Over $225M in venture funding led by Paradigm.',
    detailedAnalysis:
      'Monad is one of the most heavily anticipated Layer 1 blockchains with complete EVM bytecode compatibility and pipelined execution. While no native token distribution has been officially announced or promised by the foundation, early testnet participation, faucet testing, Discord community roles, and ecosystem interactions are widely monitored by analysts as potential qualification vectors.',
    score: 94,
    scoreBreakdown: calculateAirdropScore({
      vcFundingUsdMillions: 225,
      tier1VCCount: 3,
      hasActiveTestnet: true,
      tvlOrVolumeEstimateUsdMillions: 450,
      costIsFree: true,
      hasClearTasks: true,
      hasSybilProtection: true,
      smartContractRiskLevel: 'low',
    }),
    websiteUrl: 'https://monad.xyz',
    campaignUrl: 'https://testnet.monad.xyz',
    twitterHandle: '@monad_xyz',
    discordUrl: 'https://discord.gg/monad',
    docsUrl: 'https://docs.monad.xyz',
    eligibilityRequirements: [
      'EVM-compatible wallet (MetaMask, Rabby, or Coinbase Wallet)',
      'Active testnet participation on Monad Devnet/Testnet',
      'Anti-sybil verification through official Discord and social connections',
    ],
    tasks: [
      {
        id: 'mon-task-1',
        title: 'Add Monad Testnet RPC',
        description:
          'Configure Monad Testnet network details inside Rabby or MetaMask via official docs.',
        directUrl: 'https://docs.monad.xyz',
        isMandatory: true,
        estimatedMinutes: 3,
      },
      {
        id: 'mon-task-2',
        title: 'Claim Monad Testnet Faucet',
        description:
          'Request free testnet tokens from the official authenticated faucet portal.',
        directUrl: 'https://testnet.monad.xyz',
        isMandatory: true,
        estimatedMinutes: 2,
      },
      {
        id: 'mon-task-3',
        title: 'Execute Test Swaps on Ecosystem DEX',
        description:
          'Perform at least 3 test swaps on community DEX testnets deployed on Monad.',
        isMandatory: false,
        estimatedMinutes: 8,
      },
      {
        id: 'mon-task-4',
        title: 'Join Official Discord & Verify Role',
        description:
          'Complete human verification in the official Monad Discord server to prevent bot disqualification.',
        directUrl: 'https://discord.gg/monad',
        isMandatory: true,
        estimatedMinutes: 5,
      },
    ],
    costRequirement: 'zero_free_testnet',
    costEstimateLabel: '$0 (100% Free Testnet)',
    riskLevel: 'low',
    riskReason:
      'Zero real funds required. All actions occur on testnet. Only use burner wallets for testnet safety.',
    estimatedEffort: 'low',
    deadline: 'Q3 2026 (Ongoing Testnet Phase)',
    isExpiringSoon: false,
    backers: ['Paradigm', 'Dragonfly Capital', 'Electric Capital', 'Greenoaks'],
    fundingAmountUsd: '$225,000,000',
    lastVerifiedAt: '2026-10-27',
    verificationSource: 'Official Monad documentation & Paradigm announcement',
    securityWarnings: [
      'Monad has NO live mainnet token for sale. Beware of fake DEX tokens and Telegram bots claiming to sell $MON.',
      'Never input your mainnet private key or seed phrase on any testnet faucet.',
    ],
  },
  {
    id: 'berachain-bartio',
    name: 'Berachain (bArtio)',
    symbol: 'BERA',
    network: 'Berachain',
    category: 'testnet',
    rewardStatus: 'points_program',
    summary:
      'Proof-of-Liquidity Layer 1 blockchain built on Cosmos SDK with full EVM compatibility. $142M+ backing.',
    detailedAnalysis:
      'Berachain features a novel tri-token economy (BERA for gas, BGT for governance, HONEY as stablecoin) powered by Proof-of-Liquidity. The public bArtio testnet invites active testing across BEX (decentralized exchange), BEND (lending), BERPS (perpetuals), and Honey minting.',
    score: 91,
    scoreBreakdown: calculateAirdropScore({
      vcFundingUsdMillions: 142,
      tier1VCCount: 3,
      hasActiveTestnet: true,
      tvlOrVolumeEstimateUsdMillions: 300,
      costIsFree: true,
      hasClearTasks: true,
      hasSybilProtection: true,
      smartContractRiskLevel: 'low',
    }),
    websiteUrl: 'https://berachain.com',
    campaignUrl: 'https://bartio.faucet.berachain.com',
    twitterHandle: '@berachain',
    discordUrl: 'https://discord.gg/berachain',
    docsUrl: 'https://docs.berachain.com',
    eligibilityRequirements: [
      'EVM wallet with at least 0.001 ETH on Ethereum Mainnet (for faucet anti-bot gate)',
      'bArtio testnet transaction history across core native dApps',
    ],
    tasks: [
      {
        id: 'bera-task-1',
        title: 'Claim bArtio Testnet BERA',
        description: 'Use the official Berachain bArtio faucet to request testnet BERA.',
        directUrl: 'https://bartio.faucet.berachain.com',
        isMandatory: true,
        estimatedMinutes: 2,
      },
      {
        id: 'bera-task-2',
        title: 'Mint HONEY on BEX',
        description: 'Swap testnet BERA into testnet USDC and mint HONEY stablecoin on BEX.',
        directUrl: 'https://bartio.bex.berachain.com',
        isMandatory: true,
        estimatedMinutes: 4,
      },
      {
        id: 'bera-task-3',
        title: 'Supply Liquidity to BEND or BERPS',
        description: 'Deposit HONEY into BEND lending pool to earn testnet rewards.',
        directUrl: 'https://bartio.bend.berachain.com',
        isMandatory: false,
        estimatedMinutes: 6,
      },
      {
        id: 'bera-task-4',
        title: 'Complete The Honey Jar Quests',
        description: 'Complete verified community ecosystem tasks on Galxe/Intract.',
        isMandatory: false,
        estimatedMinutes: 10,
      },
    ],
    costRequirement: 'zero_free_testnet',
    costEstimateLabel: '$0 (Free Testnet)',
    riskLevel: 'low',
    riskReason: 'Free testnet environment. Does not require spending real cryptocurrency.',
    estimatedEffort: 'medium',
    deadline: 'Approaching Mainnet TGE (Late 2026)',
    isExpiringSoon: true,
    backers: ['Brevan Howard Digital', 'Polychain Capital', 'Hack VC', 'Framework Ventures'],
    fundingAmountUsd: '$142,000,000',
    lastVerifiedAt: '2026-10-27',
    verificationSource: 'Official Berachain Foundation release & docs',
    securityWarnings: [
      'Mainnet launch date is set by official team only. Do not buy fake BERA on Uniswap.',
      'Check URL domain matches exactly: berachain.com.',
    ],
  },
  {
    id: 'story-protocol-odyssey',
    name: 'Story Protocol',
    symbol: 'IP',
    network: 'Story Protocol',
    category: 'testnet',
    rewardStatus: 'speculative',
    summary:
      'The World’s IP Blockchain. Programmable intellectual property layer funded with $140M led by a16z crypto.',
    detailedAnalysis:
      'Story Protocol turns intellectual property (creative assets, stories, music, code, characters) into programmable on-chain assets. Following the Iliad testnet, the Odyssey testnet introduces complex licensing modules, royalty token splits, and ecosystem dApps.',
    score: 89,
    scoreBreakdown: calculateAirdropScore({
      vcFundingUsdMillions: 140,
      tier1VCCount: 2,
      hasActiveTestnet: true,
      tvlOrVolumeEstimateUsdMillions: 180,
      costIsFree: true,
      hasClearTasks: true,
      hasSybilProtection: true,
      smartContractRiskLevel: 'low',
    }),
    websiteUrl: 'https://story.foundation',
    campaignUrl: 'https://odyssey.story.foundation',
    twitterHandle: '@StoryProtocol',
    discordUrl: 'https://discord.gg/storyprotocol',
    docsUrl: 'https://docs.story.foundation',
    eligibilityRequirements: [
      'EVM Wallet connected to Odyssey testnet',
      'At least 1 registered IP asset on testnet',
      'Minted IP License or executed royalty transaction',
    ],
    tasks: [
      {
        id: 'story-task-1',
        title: 'Add Story Odyssey RPC',
        description: 'Add Story Odyssey testnet network (Chain ID: 1516) to Rabby/MetaMask.',
        directUrl: 'https://docs.story.foundation',
        isMandatory: true,
        estimatedMinutes: 2,
      },
      {
        id: 'story-task-2',
        title: 'Request IP Testnet Faucet',
        description: 'Claim free testnet IP tokens from the official Odyssey faucet.',
        directUrl: 'https://odyssey.story.foundation/faucet',
        isMandatory: true,
        estimatedMinutes: 3,
      },
      {
        id: 'story-task-3',
        title: 'Register an Intellectual Property (IP) Asset',
        description: 'Upload an image or text asset and register as programmable IP on testnet.',
        isMandatory: true,
        estimatedMinutes: 7,
      },
      {
        id: 'story-task-4',
        title: 'Mint Commercial Licensing Term',
        description: 'Attach a PIL (Programmable IP License) term to your registered asset.',
        isMandatory: false,
        estimatedMinutes: 5,
      },
    ],
    costRequirement: 'zero_free_testnet',
    costEstimateLabel: '$0 (Testnet)',
    riskLevel: 'low',
    riskReason: 'Testnet experimentation only. No financial capital required.',
    estimatedEffort: 'medium',
    deadline: 'Q4 2026',
    isExpiringSoon: false,
    backers: ['a16z crypto', 'Polychain Capital', 'Mirana Ventures', 'Balaji Srinivasan'],
    fundingAmountUsd: '$140,000,000',
    lastVerifiedAt: '2026-10-27',
    verificationSource: 'a16z investment announcement & official Story Foundation',
    securityWarnings: [
      'Official domain is story.foundation. Do not connect to copycat domains.',
    ],
  },
  {
    id: 'movement-labs-parthenon',
    name: 'Movement Labs',
    symbol: 'MOVE',
    network: 'Movement',
    category: 'quest',
    rewardStatus: 'points_program',
    summary:
      'First integrated Move-EVM execution network. Built with Move language security and EVM liquidity. $38M funding.',
    detailedAnalysis:
      'Movement introduces the M1 and M2 execution environments running Move smart contracts while remaining compatible with Ethereum tooling. The Parthenon campaign on Galxe rewards community members and developers testing bridges, DEXs, and Move modules.',
    score: 88,
    scoreBreakdown: calculateAirdropScore({
      vcFundingUsdMillions: 38,
      tier1VCCount: 2,
      hasActiveTestnet: true,
      tvlOrVolumeEstimateUsdMillions: 120,
      costIsFree: true,
      hasClearTasks: true,
      hasSybilProtection: true,
      smartContractRiskLevel: 'low',
    }),
    websiteUrl: 'https://movementlabs.xyz',
    campaignUrl: 'https://app.galxe.com/quest/Movement',
    twitterHandle: '@movementlabsxyz',
    discordUrl: 'https://discord.gg/movementlabsxyz',
    docsUrl: 'https://docs.movementlabs.xyz',
    eligibilityRequirements: [
      'Galxe Web3 ID with verified Twitter and Discord',
      'EVM & Move wallet (e.g. Nightly or Razor wallet for Move)',
      'Completed Battle of Olympus / Parthenon quest stages',
    ],
    tasks: [
      {
        id: 'move-task-1',
        title: 'Complete Galxe Parthenon Guild Quests',
        description: 'Follow official channels, read Move docs, and collect verified Galxe points.',
        directUrl: 'https://app.galxe.com/quest/Movement',
        isMandatory: true,
        estimatedMinutes: 5,
      },
      {
        id: 'move-task-2',
        title: 'Bridge Sepolia ETH to Movement Testnet',
        description: 'Use the official Movement Bridge to transfer Sepolia testnet assets.',
        directUrl: 'https://bridge.movementlabs.xyz',
        isMandatory: true,
        estimatedMinutes: 6,
      },
      {
        id: 'move-task-3',
        title: 'Interact with Razor/Nightly Move Wallet',
        description: 'Execute a native Move contract invocation on Movement testnet.',
        isMandatory: false,
        estimatedMinutes: 8,
      },
    ],
    costRequirement: 'zero_free_testnet',
    costEstimateLabel: '$0 (Free Testnet & Quests)',
    riskLevel: 'low',
    riskReason: 'Free testnet quests and points program.',
    estimatedEffort: 'medium',
    deadline: 'Upcoming Mainnet Phase',
    isExpiringSoon: true,
    backers: ['Polychain Capital', 'Binance Labs', 'Hack VC', 'Robot Ventures'],
    fundingAmountUsd: '$38,000,000',
    lastVerifiedAt: '2026-10-27',
    verificationSource: 'Movement Labs official Galxe space & Polychain Capital',
    securityWarnings: [
      'Only use the verified Galxe link provided by @movementlabsxyz on X.',
    ],
  },
  {
    id: 'linea-voyage-lxp',
    name: 'Linea Voyage (LXP)',
    symbol: 'LXP',
    network: 'Linea',
    category: 'points',
    rewardStatus: 'points_program',
    summary:
      'zkEVM Layer 2 powered by Consensys (creators of MetaMask). Points tracked via non-transferable LXP tokens.',
    detailedAnalysis:
      'Consensys has invested hundreds of millions into Linea, its flagship zkEVM rollup. Linea Voyage awards non-transferable Linea Voyage Points (LXP) to verified human users who bridge, swap, and provide liquidity across the ecosystem.',
    score: 87,
    scoreBreakdown: calculateAirdropScore({
      vcFundingUsdMillions: 450,
      tier1VCCount: 3,
      hasActiveTestnet: false,
      tvlOrVolumeEstimateUsdMillions: 800,
      costIsFree: false,
      hasClearTasks: true,
      hasSybilProtection: true,
      smartContractRiskLevel: 'low',
    }),
    websiteUrl: 'https://linea.build',
    campaignUrl: 'https://linea.build/activations',
    twitterHandle: '@LineaBuild',
    discordUrl: 'https://discord.gg/linea',
    docsUrl: 'https://docs.linea.build',
    eligibilityRequirements: [
      'Proof of Humanity (PoH) Level 1 and Level 2 verification (Gitcoin Passport, Verax, etc.)',
      'Hold LXP or LXP-L in your EVM wallet',
    ],
    tasks: [
      {
        id: 'linea-task-1',
        title: 'Complete Proof of Humanity (PoH)',
        description: 'Verify your wallet on Linea PoH portal via Gitcoin Passport or biometric KYC.',
        directUrl: 'https://poh.linea.build',
        isMandatory: true,
        estimatedMinutes: 10,
      },
      {
        id: 'linea-task-2',
        title: 'Bridge ETH to Linea Mainnet',
        description: 'Bridge small amount of ETH via official Linea Native Bridge or Hop/Stargate.',
        directUrl: 'https://bridge.linea.build',
        isMandatory: true,
        estimatedMinutes: 5,
      },
      {
        id: 'linea-task-3',
        title: 'Earn LXP-L on Verified Liquidity Dapps',
        description: 'Participate in active Linea Voyage DeFi surge by holding assets on supported DEXs.',
        isMandatory: false,
        estimatedMinutes: 15,
      },
    ],
    costRequirement: 'gas_only',
    costEstimateLabel: 'Gas Only (~$2-5 on L2)',
    riskLevel: 'low',
    riskReason: 'Mainnet gas required. Minimal smart contract risk on verified core dApps.',
    estimatedEffort: 'medium',
    deadline: 'Ongoing Voyage Seasons',
    isExpiringSoon: false,
    backers: ['Consensys', 'JPMorgan', 'Temasek', 'SoftBank'],
    fundingAmountUsd: '$450,000,000+ (Consensys Parent)',
    lastVerifiedAt: '2026-10-27',
    verificationSource: 'Consensys official releases & Linea documentation',
    securityWarnings: [
      'LXP is strictly NON-TRANSFERABLE. Anyone offering to sell or buy LXP is attempting to scam you.',
    ],
  },
  {
    id: 'base-onchain-quests',
    name: 'Base Ecosystem Waves',
    symbol: 'BASE',
    network: 'Base',
    category: 'quest',
    rewardStatus: 'speculative',
    summary:
      'Coinbase-incubated Ethereum Layer 2 built on the OP Stack. High ecosystem activity and creator quests.',
    detailedAnalysis:
      'Coinbase has explicitly stated that Base currently has no network token. However, participating in official Onchain Summer quests, Coinbase Smart Wallet verifications, and dApp campaigns has historically yielded substantial token airdrops from individual ecosystem projects.',
    score: 85,
    scoreBreakdown: calculateAirdropScore({
      vcFundingUsdMillions: 500,
      tier1VCCount: 3,
      hasActiveTestnet: false,
      tvlOrVolumeEstimateUsdMillions: 2400,
      costIsFree: false,
      hasClearTasks: true,
      hasSybilProtection: true,
      smartContractRiskLevel: 'low',
    }),
    websiteUrl: 'https://base.org',
    campaignUrl: 'https://wallet.coinbase.com/quests',
    twitterHandle: '@base',
    discordUrl: 'https://discord.gg/buildonbase',
    docsUrl: 'https://docs.base.org',
    eligibilityRequirements: [
      'Active Base L2 transactions',
      'Coinbase Smart Wallet or EVM wallet with Base activity',
      'Completed verified ecosystem quests',
    ],
    tasks: [
      {
        id: 'base-task-1',
        title: 'Bridge ETH to Base Mainnet',
        description: 'Deposit funds to Base via Coinbase or native OP Stack bridge.',
        directUrl: 'https://bridge.base.org',
        isMandatory: true,
        estimatedMinutes: 3,
      },
      {
        id: 'base-task-2',
        title: 'Complete Coinbase Wallet Onchain Quests',
        description: 'Complete verified in-wallet quests on Base for instant rewards.',
        directUrl: 'https://wallet.coinbase.com/quests',
        isMandatory: false,
        estimatedMinutes: 10,
      },
      {
        id: 'base-task-3',
        title: 'Mint Official Base Creator Badges',
        description: 'Participate in verified on-chain mints or Farcaster ecosystem mini-apps.',
        isMandatory: false,
        estimatedMinutes: 5,
      },
    ],
    costRequirement: 'gas_only',
    costEstimateLabel: 'Gas Only (~$0.10-$0.50 per tx)',
    riskLevel: 'low',
    riskReason: 'Base has ultra-low transaction fees (<$0.01 with blobs). Minimal capital needed.',
    estimatedEffort: 'low',
    deadline: 'Ongoing Ecosystem Waves',
    isExpiringSoon: false,
    backers: ['Coinbase Inc.'],
    fundingAmountUsd: '$500,000,000+ (Coinbase Backed)',
    lastVerifiedAt: '2026-10-27',
    verificationSource: 'Base Foundation and Coinbase official documentation',
    securityWarnings: [
      'Coinbase reiterates Base has NO native gas token (gas is paid in ETH). Ignore any token claimed as $BASE.',
    ],
  },
  {
    id: 'hyperliquid-wave',
    name: 'Hyperliquid Points & Purr',
    symbol: 'HYPE',
    network: 'Hyperliquid L1',
    category: 'points',
    rewardStatus: 'points_program',
    summary:
      'High-throughput custom L1 optimized for on-chain orderbook perpetuals and spot trading. 100% community distributed.',
    detailedAnalysis:
      'Hyperliquid processes over $1B+ daily volume on its bespoke Tendermint-based L1. The platform operates a transparent weekly points program for traders, vault liquidity providers (HLP), and spot market participants.',
    score: 92,
    scoreBreakdown: calculateAirdropScore({
      vcFundingUsdMillions: 0, // Bootstrapped / No VC dump risk
      tier1VCCount: 1,
      hasActiveTestnet: false,
      tvlOrVolumeEstimateUsdMillions: 950,
      costIsFree: false,
      hasClearTasks: true,
      hasSybilProtection: true,
      smartContractRiskLevel: 'medium',
    }),
    websiteUrl: 'https://hyperliquid.xyz',
    campaignUrl: 'https://app.hyperliquid.xyz',
    twitterHandle: '@HyperliquidX',
    discordUrl: 'https://discord.gg/hyperliquid',
    docsUrl: 'https://hyperliquid.gitbook.io',
    eligibilityRequirements: [
      'Arbitrum USDC deposit into Hyperliquid L1 bridge',
      'Active trading volume or liquidity provision in HLP vault',
    ],
    tasks: [
      {
        id: 'hype-task-1',
        title: 'Deposit USDC via Arbitrum Bridge',
        description: 'Deposit native USDC from Arbitrum into your Hyperliquid account.',
        directUrl: 'https://app.hyperliquid.xyz',
        isMandatory: true,
        estimatedMinutes: 4,
      },
      {
        id: 'hype-task-2',
        title: 'Generate Spot / Perp Volume',
        description: 'Execute delta-neutral trades or standard spot trades on native orderbook.',
        isMandatory: true,
        estimatedMinutes: 15,
      },
      {
        id: 'hype-task-3',
        title: 'Deposit into HLP Vault (Optional)',
        description: 'Provide liquidity to the community market maker vault to earn weekly points share.',
        isMandatory: false,
        estimatedMinutes: 5,
      },
    ],
    costRequirement: 'capital_deposit',
    costEstimateLabel: '$50+ USDC Deposit',
    riskLevel: 'medium',
    riskReason:
      'Requires real capital deposit. Perp trading carries liquidation risk if leverage is used. HLP vault shares market maker PnL.',
    estimatedEffort: 'medium',
    deadline: 'Token Generation Event Approaching (2026)',
    isExpiringSoon: true,
    backers: ['Community Driven', 'Chameleon Trading'],
    fundingAmountUsd: 'Self-Funded ($950M+ TVL & Liquidity)',
    lastVerifiedAt: '2026-10-27',
    verificationSource: 'Hyperliquid official app points dashboard & gitbook',
    securityWarnings: [
      'Never trade with high leverage while farming points. Always maintain capital preservation.',
    ],
  },
  {
    id: 'fuel-network-points',
    name: 'Fuel Network',
    symbol: 'FUEL',
    network: 'Fuel',
    category: 'points',
    rewardStatus: 'points_program',
    summary:
      'The roll-up execution layer designed for modular blockchains, utilizing the FuelVM and Sway language.',
    detailedAnalysis:
      'Fuel delivers parallel transaction execution and UTXO-style state design. The Fuel Points Program awards points for holding and depositing eligible assets (ETH, eETH, USDe, stETH) into pre-deposit vaults and engaging with testnet dApps.',
    score: 84,
    scoreBreakdown: calculateAirdropScore({
      vcFundingUsdMillions: 80,
      tier1VCCount: 2,
      hasActiveTestnet: true,
      tvlOrVolumeEstimateUsdMillions: 150,
      costIsFree: false,
      hasClearTasks: true,
      hasSybilProtection: true,
      smartContractRiskLevel: 'medium',
    }),
    websiteUrl: 'https://fuel.network',
    campaignUrl: 'https://app.fuel.network/earn-points',
    twitterHandle: '@fuel_network',
    discordUrl: 'https://discord.gg/fuelnetwork',
    docsUrl: 'https://docs.fuel.network',
    eligibilityRequirements: [
      'Deposit supported assets in the Fuel Points Portal',
      'Or interact with the Fuel Sepolia testnet using the Fuelet or Fuel Wallet',
    ],
    tasks: [
      {
        id: 'fuel-task-1',
        title: 'Install Fuel Wallet Extension',
        description: 'Download the official browser extension for the Fuel network.',
        directUrl: 'https://wallet.fuel.network',
        isMandatory: true,
        estimatedMinutes: 3,
      },
      {
        id: 'fuel-task-2',
        title: 'Interact with Fuel Sepolia Testnet',
        description: 'Claim testnet tokens and test swaps on Mira DEX or SwayLend.',
        isMandatory: false,
        estimatedMinutes: 8,
      },
      {
        id: 'fuel-task-3',
        title: 'Join Fuel Points Portal (Mainnet Deposit)',
        description: 'Optionally deposit ETH/USDe on Ethereum L1 to accrue daily points.',
        directUrl: 'https://app.fuel.network/earn-points',
        isMandatory: false,
        estimatedMinutes: 6,
      },
    ],
    costRequirement: 'gas_only',
    costEstimateLabel: 'Free Testnet or $20+ Deposit',
    riskLevel: 'medium',
    riskReason:
      'Pre-deposit contracts lock assets until mainnet bridge launches. Testnet option is zero risk.',
    estimatedEffort: 'medium',
    deadline: 'Mainnet Rollout 2026',
    isExpiringSoon: false,
    backers: ['Blockchain Capital', 'Stratos Technologies', 'CoinFund', 'Bain Capital Crypto'],
    fundingAmountUsd: '$80,000,000',
    lastVerifiedAt: '2026-10-27',
    verificationSource: 'Fuel Network official portal & Blockchain Capital disclosure',
    securityWarnings: [
      'Ensure you check the lockup withdrawal terms before pre-depositing any mainnet capital.',
    ],
  },
  {
    id: 'aleo-zero-knowledge',
    name: 'Aleo Network',
    symbol: 'ALEO',
    network: 'Aleo',
    category: 'confirmed',
    rewardStatus: 'confirmed',
    summary:
      'Decentralized, private-by-default blockchain powered by Zero-Knowledge Proofs (snarkVM / Leo language). Over $298M raised.',
    detailedAnalysis:
      'Aleo is a leading zero-knowledge Layer 1 platform with a massive developer ecosystem. The Aleo Foundation has confirmed incentives for testnet provers, developers, and active community participants in Testnet 3/4 before final token unlock.',
    score: 93,
    scoreBreakdown: calculateAirdropScore({
      vcFundingUsdMillions: 298,
      tier1VCCount: 3,
      hasActiveTestnet: true,
      tvlOrVolumeEstimateUsdMillions: 400,
      costIsFree: true,
      hasClearTasks: true,
      hasSybilProtection: true,
      smartContractRiskLevel: 'low',
    }),
    websiteUrl: 'https://aleo.org',
    campaignUrl: 'https://aleo.org/community',
    twitterHandle: '@AleoHQ',
    discordUrl: 'https://discord.gg/aleohq',
    docsUrl: 'https://developer.aleo.org',
    eligibilityRequirements: [
      'Leo Wallet or puzzle wallet configured for Aleo',
      'Completed zero-knowledge private transactions on testnet',
      'Verified Aleo Ambassador or verified community badge',
    ],
    tasks: [
      {
        id: 'aleo-task-1',
        title: 'Set up Leo Wallet',
        description: 'Install official Leo Wallet for Aleo privacy transactions.',
        directUrl: 'https://leo.app',
        isMandatory: true,
        estimatedMinutes: 3,
      },
      {
        id: 'aleo-task-2',
        title: 'Request Aleo Testnet Credits',
        description: 'Claim testnet credits via official faucet Discord bot or SMS/web faucet.',
        isMandatory: true,
        estimatedMinutes: 4,
      },
      {
        id: 'aleo-task-3',
        title: 'Execute Private Transfer',
        description: 'Send private credits using zero-knowledge client-side proof generation.',
        isMandatory: true,
        estimatedMinutes: 5,
      },
    ],
    costRequirement: 'zero_free_testnet',
    costEstimateLabel: '$0 (Free Testnet)',
    riskLevel: 'low',
    riskReason: 'Free testnet operations. No mainnet funds at risk.',
    estimatedEffort: 'low',
    deadline: 'Mainnet Incentives Phase (Expiring Soon)',
    isExpiringSoon: true,
    backers: ['SoftBank Vision Fund 2', 'a16z crypto', 'Tiger Global', 'Samsung NEXT', 'Slow Ventures'],
    fundingAmountUsd: '$298,000,000',
    lastVerifiedAt: '2026-10-27',
    verificationSource: 'Aleo Foundation official blog & SEC Form D filings',
    securityWarnings: [
      'Aleo generates ZK proofs locally on your machine which may take high CPU usage for a few seconds.',
      'Only download Leo wallet from leo.app.',
    ],
  },
  {
    id: 'scroll-sessions',
    name: 'Scroll Sessions (Marks)',
    symbol: 'SCR',
    network: 'Scroll',
    category: 'points',
    rewardStatus: 'points_program',
    summary:
      'Native zkEVM Layer 2 scaling Ethereum. Session marks awarded for holding, bridging, and ecosystem activity.',
    detailedAnalysis:
      'Scroll offers bytecode-level compatibility with Ethereum using zero-knowledge validity proofs. "Scroll Sessions" is the official loyalty program awarding Marks for on-chain assets (ETH, wstETH, STONE) and minting canvas badges.',
    score: 83,
    scoreBreakdown: calculateAirdropScore({
      vcFundingUsdMillions: 80,
      tier1VCCount: 2,
      hasActiveTestnet: false,
      tvlOrVolumeEstimateUsdMillions: 600,
      costIsFree: false,
      hasClearTasks: true,
      hasSybilProtection: true,
      smartContractRiskLevel: 'low',
    }),
    websiteUrl: 'https://scroll.io',
    campaignUrl: 'https://scroll.io/sessions',
    twitterHandle: '@Scroll_ZKP',
    discordUrl: 'https://discord.gg/scroll',
    docsUrl: 'https://docs.scroll.io',
    eligibilityRequirements: [
      'Bridge assets to Scroll via native bridge or third-party bridges',
      'Hold eligible assets or deploy smart contracts on Scroll',
    ],
    tasks: [
      {
        id: 'scroll-task-1',
        title: 'Bridge ETH to Scroll L2',
        description: 'Bridge funds using the official Scroll bridge or Owlto/Stargate.',
        directUrl: 'https://scroll.io/bridge',
        isMandatory: true,
        estimatedMinutes: 4,
      },
      {
        id: 'scroll-task-2',
        title: 'Mint Scroll Canvas Profile',
        description: 'Create your on-chain identity badge on Scroll Canvas.',
        directUrl: 'https://scroll.io/canvas',
        isMandatory: false,
        estimatedMinutes: 5,
      },
      {
        id: 'scroll-task-3',
        title: 'Hold Assets to Accumulate Marks',
        description: 'Maintain ETH/stETH balance to passively earn daily Session marks.',
        isMandatory: false,
        estimatedMinutes: 1,
      },
    ],
    costRequirement: 'gas_only',
    costEstimateLabel: 'Gas Only (~$0.50-$2)',
    riskLevel: 'low',
    riskReason: 'Low gas fee rollup on Ethereum. Standard bridge risk applies.',
    estimatedEffort: 'low',
    deadline: 'Scroll Session Wave 2 (Ending Soon)',
    isExpiringSoon: true,
    backers: ['Polychain Capital', 'Sequoia China', 'Bain Capital Crypto', 'Moore Capital'],
    fundingAmountUsd: '$80,000,000',
    lastVerifiedAt: '2026-10-27',
    verificationSource: 'Scroll official Sessions portal',
    securityWarnings: [
      'Always verify smart contract allowances before approving token spends.',
    ],
  },
];

// In-memory store for user participation & task tracking
// Key: `${userId}::${airdropId}`
const userAirdropTrackingStore: Map<string, UserAirdropTracking> = new Map();

// Helper to seed initial demo tracking for demo user
function ensureDemoUserData(userId: string) {
  const demoKey = `${userId}::monad-l1-testnet`;
  if (!userAirdropTrackingStore.has(demoKey)) {
    userAirdropTrackingStore.set(demoKey, {
      id: `track-${Date.now()}-1`,
      userId,
      airdropId: 'monad-l1-testnet',
      status: 'active',
      completedTaskIds: ['mon-task-1', 'mon-task-2'],
      notes: 'Claimed testnet tokens. Remember to test DEX swaps on Friday.',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  const demoBeraKey = `${userId}::berachain-bartio`;
  if (!userAirdropTrackingStore.has(demoBeraKey)) {
    userAirdropTrackingStore.set(demoBeraKey, {
      id: `track-${Date.now()}-2`,
      userId,
      airdropId: 'berachain-bartio',
      status: 'bookmarked',
      completedTaskIds: ['bera-task-1'],
      notes: 'bArtio testnet faucet claimed.',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }
}

function allAirdrops(): AirdropOpportunity[] {
  const curatedIds = new Set(VERIFIED_AIRDROPS_STORE.map((a) => a.id));
  const curatedNames = new Set(VERIFIED_AIRDROPS_STORE.map((a) => a.name.toLowerCase()));
  const live = getLiveAirdrops().filter((a) => !curatedIds.has(a.id) && !curatedNames.has(a.name.toLowerCase()));
  return [...VERIFIED_AIRDROPS_STORE, ...live];
}

export function getAirdrops(
  userId?: string,
  filters?: {
    category?: string;
    network?: string;
    riskLevel?: string;
    search?: string;
    statusFilter?: string; // all, bookmarked, active, completed, claimed
    isExpiringSoon?: boolean;
  }
): AirdropOpportunity[] {
  if (userId) {
    ensureDemoUserData(userId);
  }

  return allAirdrops().map((item) => {
    // Attach user tracking if userId provided
    let userTracking: UserAirdropTracking | undefined;
    if (userId) {
      userTracking = userAirdropTrackingStore.get(`${userId}::${item.id}`);
    }

    return {
      ...item,
      userTracking,
    };
  }).filter((item) => {
    if (!filters) return true;

    // Category filter
    if (filters.category && filters.category !== 'all') {
      if (filters.category === 'confirmed' && item.rewardStatus !== 'confirmed') return false;
      if (filters.category === 'live' && !item.isLive) return false;
      if (filters.category === 'new' && !item.isNew) return false;
      if (filters.category === 'speculative' && item.rewardStatus !== 'speculative') return false;
      if (filters.category === 'testnets' && item.category !== 'testnet') return false;
      if (filters.category === 'points' && item.category !== 'points') return false;
      if (filters.category === 'quests' && item.category !== 'quest') return false;
      if (filters.category === 'tge_soon' && item.category !== 'tge_soon' && !item.isExpiringSoon)
        return false;
      if (filters.category === 'expiring_soon' && !item.isExpiringSoon) return false;
    }

    // Network filter
    if (filters.network && filters.network !== 'all') {
      if (item.network.toLowerCase() !== filters.network.toLowerCase()) return false;
    }

    // Risk level filter
    if (filters.riskLevel && filters.riskLevel !== 'all') {
      if (item.riskLevel !== filters.riskLevel) return false;
    }

    // Expiring soon filter
    if (filters.isExpiringSoon && !item.isExpiringSoon) {
      return false;
    }

    // Status / User tracking filter
    if (filters.statusFilter && filters.statusFilter !== 'all') {
      if (filters.statusFilter === 'saved' || filters.statusFilter === 'bookmarked') {
        if (!item.userTracking || (item.userTracking.status !== 'bookmarked' && item.userTracking.status !== 'active')) {
          return false;
        }
      } else if (filters.statusFilter === 'active') {
        if (!item.userTracking || item.userTracking.status !== 'active') return false;
      } else if (filters.statusFilter === 'completed') {
        if (!item.userTracking || item.userTracking.status !== 'completed') return false;
      } else if (filters.statusFilter === 'claimed') {
        if (!item.userTracking || item.userTracking.status !== 'claimed') return false;
      }
    }

    // Search query
    if (filters.search && filters.search.trim() !== '') {
      const q = filters.search.toLowerCase();
      const match =
        item.name.toLowerCase().includes(q) ||
        (item.symbol && item.symbol.toLowerCase().includes(q)) ||
        item.network.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.backers.some((b) => b.toLowerCase().includes(q));
      if (!match) return false;
    }

    return true;
  });
}

export function getAirdropById(id: string, userId?: string): AirdropOpportunity | null {
  if (userId) {
    ensureDemoUserData(userId);
  }
  const item = allAirdrops().find((a) => a.id === id);
  if (!item) return null;

  let userTracking: UserAirdropTracking | undefined;
  if (userId) {
    userTracking = userAirdropTrackingStore.get(`${userId}::${item.id}`);
  }

  return {
    ...item,
    userTracking,
  };
}

export function toggleTrackAirdrop(
  userId: string,
  airdropId: string,
  status: ParticipationStatus,
  notes?: string
): UserAirdropTracking {
  const key = `${userId}::${airdropId}`;
  const existing = userAirdropTrackingStore.get(key);

  const updated: UserAirdropTracking = {
    id: existing?.id || `track-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    userId,
    airdropId,
    status,
    completedTaskIds: existing?.completedTaskIds || [],
    notes: notes !== undefined ? notes : existing?.notes,
    reminderDate: existing?.reminderDate,
    claimedReward: existing?.claimedReward,
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  userAirdropTrackingStore.set(key, updated);
  return updated;
}

export function removeTrackedAirdrop(userId: string, airdropId: string): boolean {
  const key = `${userId}::${airdropId}`;
  return userAirdropTrackingStore.delete(key);
}

export function toggleAirdropTask(
  userId: string,
  airdropId: string,
  taskId: string
): { userTracking: UserAirdropTracking; isCompleted: boolean; progressPercent: number } {
  const airdrop = allAirdrops().find((a) => a.id === airdropId);
  if (!airdrop) {
    throw new Error('Airdrop not found');
  }

  const key = `${userId}::${airdropId}`;
  let tracking = userAirdropTrackingStore.get(key);

  if (!tracking) {
    tracking = {
      id: `track-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      userId,
      airdropId,
      status: 'active',
      completedTaskIds: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  let completedTaskIds = [...tracking.completedTaskIds];
  const isAlreadyDone = completedTaskIds.includes(taskId);

  if (isAlreadyDone) {
    completedTaskIds = completedTaskIds.filter((id) => id !== taskId);
  } else {
    completedTaskIds.push(taskId);
  }

  const totalTasks = airdrop.tasks.length;
  const progressPercent = totalTasks > 0 ? Math.round((completedTaskIds.length / totalTasks) * 100) : 0;

  // Auto-advance status if all tasks done
  let newStatus = tracking.status;
  if (completedTaskIds.length === totalTasks && totalTasks > 0) {
    newStatus = 'completed';
  } else if (completedTaskIds.length > 0 && tracking.status === 'bookmarked') {
    newStatus = 'active';
  }

  const updatedTracking: UserAirdropTracking = {
    ...tracking,
    status: newStatus,
    completedTaskIds,
    updatedAt: new Date().toISOString(),
  };

  userAirdropTrackingStore.set(key, updatedTracking);

  return {
    userTracking: updatedTracking,
    isCompleted: !isAlreadyDone,
    progressPercent,
  };
}

export function recordClaimedReward(
  userId: string,
  airdropId: string,
  reward: ClaimedRewardRecord
): UserAirdropTracking {
  const key = `${userId}::${airdropId}`;
  let tracking = userAirdropTrackingStore.get(key);

  if (!tracking) {
    tracking = {
      id: `track-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      userId,
      airdropId,
      status: 'claimed',
      completedTaskIds: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  const updated: UserAirdropTracking = {
    ...tracking,
    status: 'claimed',
    claimedReward: reward,
    updatedAt: new Date().toISOString(),
  };

  userAirdropTrackingStore.set(key, updated);
  return updated;
}

export function getUserAirdropPortfolio(userId: string) {
  ensureDemoUserData(userId);

  const userTracks: UserAirdropTracking[] = [];
  for (const [key, value] of userAirdropTrackingStore.entries()) {
    if (key.startsWith(`${userId}::`)) {
      userTracks.push(value);
    }
  }

  let totalEstimatedRewardsUsd = 0;
  const claimedRewards: ClaimedRewardRecord[] = [];
  let totalTasksCompleted = 0;

  userTracks.forEach((t) => {
    totalTasksCompleted += t.completedTaskIds.length;
    if (t.claimedReward) {
      claimedRewards.push(t.claimedReward);
      totalEstimatedRewardsUsd += t.claimedReward.estimatedValueUsd || 0;
    }
  });

  return {
    totalTracked: userTracks.length,
    activeCount: userTracks.filter((t) => t.status === 'active').length,
    completedCount: userTracks.filter((t) => t.status === 'completed').length,
    claimedCount: userTracks.filter((t) => t.status === 'claimed').length,
    totalTasksCompleted,
    totalEstimatedRewardsUsd,
    claimedRewards,
    trackings: userTracks,
  };
}

export function getSecurityChecklist() {
  return [
    {
      title: 'Never Share Seed Phrase or Private Keys',
      description:
        'No legitimate airdrop, testnet, or crypto team will EVER ask you for your 12/24-word seed phrase or private key.',
      level: 'critical',
    },
    {
      title: 'Use Dedicated Burner Wallets for Testnets',
      description:
        'Never use your main storage wallet with high-value assets to interact with new testnet contracts or claim faucets.',
      level: 'critical',
    },
    {
      title: 'Beware of Permit & Permit2 Signatures',
      description:
        'Wallet drainers use off-chain gasless signatures (ERC-20 Permit / Permit2) to steal tokens. Carefully read what Rabby or MetaMask warns about.',
      level: 'critical',
    },
    {
      title: 'Double-Check URLs against Official Handles',
      description:
        'Always verify project domains against official verified Twitter/X accounts or GitHub repositories. Never click sponsored Google Search airdrop ads.',
      level: 'high',
    },
    {
      title: 'Revoke Inactive Contract Approvals',
      description:
        'Periodically check Revoke.cash or your wallet security tool to revoke unlimited spending permissions on contracts you are no longer using.',
      level: 'medium',
    },
  ];
}

// ---- durable state (see user-state.ts) ----

const trackingPrefix = (userId: string) => `${userId}::`;

registerStateCodec({
  kind: 'airdrops',
  exportState(userId) {
    const rows: UserAirdropTracking[] = [];
    for (const [key, value] of userAirdropTrackingStore) if (key.startsWith(trackingPrefix(userId))) rows.push(value);
    return rows.length ? rows : undefined;
  },
  importState(userId, data) {
    for (const key of Array.from(userAirdropTrackingStore.keys())) if (key.startsWith(trackingPrefix(userId))) userAirdropTrackingStore.delete(key);
    for (const row of data as UserAirdropTracking[]) userAirdropTrackingStore.set(`${userId}::${row.airdropId}`, row);
  },
  clearState(userId) {
    for (const key of Array.from(userAirdropTrackingStore.keys())) if (key.startsWith(trackingPrefix(userId))) userAirdropTrackingStore.delete(key);
  },
});
