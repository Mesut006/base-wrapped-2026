export const YEAR = 2026;
/** 2026-01-01T00:00:00Z */
export const YEAR_START = 1767225600;
/** 2027-01-01T00:00:00Z */
export const YEAR_END = 1798761600;

/** Kullanıcının kendi başlattığı tek bir işlem (EOA tx ya da smart wallet user operation) */
export interface ActivityTx {
  hash: string;
  /** unix saniye */
  timestamp: number;
  /** etkileşilen adres (küçük harf); kontrat deploy ise null */
  to: string | null;
  /** input "0x" değilse kontrat çağrısı sayılır */
  isContractCall: boolean;
  /** kontrat oluşturma */
  isDeploy: boolean;
  success: boolean;
  /** wei cinsinden ödenen L2 ücreti (yaklaşık) */
  feeWei: bigint;
  /** gönderilen ETH (wei) */
  valueWei: bigint;
}

export interface TokenTransfer {
  hash: string;
  timestamp: number;
  from: string;
  to: string;
  contract: string;
  symbol: string;
}

export interface NftTransfer {
  hash: string;
  timestamp: number;
  from: string;
  to: string;
  contract: string;
  name: string;
}

export interface RawActivity {
  address: string;
  isSmartWallet: boolean;
  txs: ActivityTx[];
  tokenTransfers: TokenTransfer[];
  nftTransfers: NftTransfer[];
  /** Veri kaynağı limitlere takıldıysa true */
  truncated: boolean;
  /** Teşhis için: sessizce atlanan hatalar ve sorgu sayıları */
  warnings?: string[];
  queries?: { blocks: number; transferQueries: number };
}

export interface TopContract {
  address: string;
  name: string | null;
  count: number;
}

export interface WrappedStats {
  address: string;
  year: number;
  isSmartWallet: boolean;
  txCount: number;
  failedTxCount: number;
  feesEth: number;
  ethSent: number;
  activeDays: number;
  longestStreak: number;
  /** 0-11 */
  busiestMonth: number | null;
  busiestMonthCount: number;
  /** 0=Pazar .. 6=Cumartesi */
  busiestWeekday: number | null;
  /** 0-23 (kullanıcının saat dilimine göre) */
  busiestHour: number | null;
  nightOwlRatio: number;
  firstTx: number | null;
  lastTx: number | null;
  uniqueContracts: number;
  topContracts: TopContract[];
  contractsDeployed: number;
  nftMints: number;
  tokensTouched: number;
  monthly: number[];
  truncated: boolean;
}
