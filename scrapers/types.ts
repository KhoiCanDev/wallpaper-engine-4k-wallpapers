export interface QuoteCatalogEntry {
  id?: string;
  quote: string;
  author: string;
  wordCount?: number;
  likes?: number;
  tags?: string[];
  url?: string;
}

export interface RefreshQuotesOptions {
  catalogPath?: string;
}

export interface HttpStatusError extends Error {
  status: number;
}
