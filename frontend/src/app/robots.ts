import type {MetadataRoute} from "next";
import {SITE_ORIGIN} from "@/lib/seo";
// Allow crawling so page-level noindex directives can be seen. Not an access control.
export default function robots():MetadataRoute.Robots{return {rules:{userAgent:"*",allow:"/"},sitemap:SITE_ORIGIN+"/sitemap.xml"};}
