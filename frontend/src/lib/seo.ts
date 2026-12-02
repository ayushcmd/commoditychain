import type { Metadata } from "next";

export const SITE_ORIGIN="https://commoditychain.vercel.app";
export const SITE_NAME="CommodityChain";
export const SHARE_IMAGE="/social-image";
export const PAGE_SEO={
  "/":{title:"Commodity Market Dashboard",description:"Explore timestamped energy and metals futures quotes, market heatmaps and historical risk statistics with visible source and freshness labels.",index:true},
  "/about":{title:"Commodity Research Platform",description:"Discover CommodityChain's commodity research tools, data sources, historical analysis, India economic snapshots and hypothetical portfolio features.",index:true},
  "/explorer":{title:"Commodity Price Explorer",description:"Explore observed commodity price history, moving averages, RSI and MACD with data coverage and indicator limitations.",index:true},
  "/correlation":{title:"Commodity Return Correlation",description:"Compare commodity return correlations using matched historical observation intervals and visible sample counts.",index:true},
  "/converter":{title:"Commodity Unit and Currency Converter",description:"Convert commodity units and currencies with source-labeled exchange rate observations and explicit unit conventions.",index:true},
  "/simulator":{title:"Commodity Price Shock Simulator",description:"Explore illustrative commodity price shock scenarios and possible modeled economic effects, with assumptions and limitations.",index:true},
  "/india":{title:"India Fuel Prices and Economic Indicators",description:"Explore source-linked published Indian fuel and macroeconomic snapshots, observation dates and separate hypothetical oil-price scenarios.",index:true},
  "/calendar":{title:"Economic Release Calendar",description:"Browse source-linked economic release schedules and calendar dates in Indian Standard Time, subject to review and official updates.",index:true},
  "/map":{title:"Global Commodity Map",description:"Explore illustrative country commodity profiles and geographic market relationships.",index:false},
  "/learn":{title:"Commodity Learning Centre",description:"Read introductory educational material about commodity markets and research methods.",index:false},
  "/news":{title:"Commodity News",description:"Browse source-labeled commodity market headlines, with availability and freshness indicators.",index:false},
  "/analyst":{title:"AI Commodity Analyst",description:"Ask educational commodity research questions with AI-generated answers and provider context where available.",index:false},
  "/watchlist":{title:"Hypothetical Portfolio",description:"Track browser-local hypothetical commodity positions, marked valuation and illustrative stress scenarios.",index:false},
  "/alerts":{title:"Commodity Price Alerts",description:"Manage browser-local price thresholds and one-shot alert conditions.",index:false},
  "/reports":{title:"Research Report Generator",description:"Generate frozen market research snapshots and optional private hypothetical portfolio reports locally.",index:false},
  "/export":{title:"Commodity Data Export",description:"Download available commodity price observations in CSV or JSON format.",index:false},
} as const;
export type SeoPath=keyof typeof PAGE_SEO;
export function isPreview(env:Record<string,string|undefined>=process.env):boolean{
  return env.VERCEL_ENV==="preview"||env.VERCEL_ENV==="development"||
    ["deploy-preview","branch-deploy","dev"].includes(env.CONTEXT??"");
}
export function canonicalUrl(path:SeoPath):string{return new URL(path,SITE_ORIGIN).href;}
export function indexablePaths():SeoPath[]{
  return (Object.keys(PAGE_SEO) as SeoPath[]).filter(path=>PAGE_SEO[path].index);
}
export function pageMetadata(path:SeoPath,preview=isPreview()):Metadata{
  const page=PAGE_SEO[path];
  const title=page.title+" | "+SITE_NAME;
  const canonical=canonicalUrl(path);
  return {
    title:{absolute:title},description:page.description,alternates:{canonical},
    robots:{index:page.index&&!preview,follow:true},
    openGraph:{type:"website",siteName:SITE_NAME,locale:"en_IN",title,description:page.description,url:canonical,
      images:[{url:SITE_ORIGIN+SHARE_IMAGE,width:1200,height:630,alt:"CommodityChain — commodity market research and analytics"}]},
    twitter:{card:"summary_large_image",title,description:page.description,images:[SITE_ORIGIN+SHARE_IMAGE]},
  };
}
