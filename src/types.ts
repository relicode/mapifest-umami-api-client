export type User = {
  id: string;
  username: string;
  isAdmin: boolean;
  createdAt: string;
};

export type Website = {
  id: string;
  userId: string;
  revId: number;
  name: string;
  domain: string;
  shareId: string;
  createdAt: Date;
};

export type Report = {
  id: string;
  userId: string;
  websiteId: string;
  type: string;
  name: string;
  description: string;
  parameters: string;
  createdAt: Date;
  updatedAt: Date;
};

export type Team = {
  id: string;
  name: string;
  createdAt: string;
};

export type TeamUser = {
  id: string;
  teamId: string;
  userId: string;
  role: string;
  createdAt: Date;
};

export type Share = {
  id: string;
  token: string;
};

export type WebsiteActive = {
  x: number;
};

export type WebsiteMetric = {
  x: string;
  y: number;
};

export type WebsiteEventMetric = {
  x: string;
  t: string;
  y: number;
};

export type WebsitePageviews = {
  pageviews: { x: string; y: number }[];
  sessions: { x: string; y: number }[];
};

export type WebsiteStats = {
  pageviews: { value: number; prev: number };
  visitors: { value: number; prev: number };
  visits: { value: number; prev: number };
  bounces: { value: number; prev: number };
  totaltime: { value: number; prev: number };
};

export type WebsiteSessionWeekly = number[][];

export type WebsiteSessionStats = {
  countries: { value: number };
  events: { value: number };
  pageviews: { value: number };
  visitors: { value: number };
  visits: { value: number };
};

export type RealtimeUpdate = {
  pageviews: unknown[];
  sessions: unknown[];
  events: unknown[];
  timestamp: number;
};

export type RealtimeInit = {
  websites: Website[];
  token: string;
  data: RealtimeUpdate;
};

export type SessionActivity = {
  createdAt: Date;
  urlPath: string;
  urlQuery: string;
  referrerDomain: string;
  eventId: string;
  eventType: number;
  eventName: string;
  visitId: string;
};

export type SessionData = {
  websiteId: string;
  sessionId: string;
  dataKey: string;
  dataType: string;
  stringValue: string;
  numberValue: number;
  dateValue: Date;
  createdAt: Date;
};

export type WebsiteEvent = {
  id: string;
  websiteId: string;
  sessionId: string;
  createdAt: Date;
  urlPath: string;
  urlQuery: string;
  referrerPath: string;
  referrerQuery: string;
  referrerDomain: string;
  pageTitle: string;
  eventType: number;
  eventName: string;
};

export type WebsiteSession = {
  id: string;
  websiteId: string;
  hostname: string;
  browser: string;
  os: string;
  device: string;
  screen: string;
  language: string;
  country: string;
  subdivision1: string;
  city: string;
  firstAt: Date;
  lastAt: Date;
  visits: number;
  views: number;
  events?: number;
  totaltime?: number;
  createdAt: Date;
};

export type WebsiteEventData = {
  eventName: string;
  propertyName: string;
  dataType: number;
  propertyValue?: string;
  total: number;
};

export type WebsiteEventDataStats = {
  events: number;
  properties: number;
  records: number;
};

export type WebsiteSessionData = {
  propertyName: string;
  total: number;
};

export type WebsiteDataField = {
  propertyName: string;
  dataType: number;
  value: string;
  total: number;
};

export type WebsiteDataValue = {
  value: string;
  total: number;
};

export type Empty = Record<string, never>;

export type SearchParams = {
  search?: string;
  page?: number;
  pageSize?: number;
  orderBy?: string;
  sortDescending?: boolean;
};

export type WebsiteSearchParams = SearchParams & {
  userId?: string;
  teamId?: string;
  includeTeams?: boolean;
};

export type UserSearchParams = SearchParams & {
  teamId?: string;
};

export type TeamSearchParams = SearchParams & {
  userId?: string;
};

export type ReportSearchParams = SearchParams & {
  userId?: string;
  websiteId?: string;
};

export type SearchResult<T> = {
  data: T;
  count: number;
  pageSize: number;
  page: number;
  orderBy?: string;
};

export type DateRange = {
  startDate: string;
  endDate: string;
};

export type EventPayload = {
  data: Record<string, unknown>;
  hostname: string;
  language: string;
  referrer: string;
  screen: string;
  title: string;
  url: string;
  website: string;
  name: string;
};

export type SendEvent = {
  type: 'event';
  payload: EventPayload;
};
