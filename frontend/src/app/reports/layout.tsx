import type {ReactNode} from "react";
import {pageMetadata} from "@/lib/seo";
export const metadata=pageMetadata("/reports");
export default function Layout({children}:{children:ReactNode}){return children;}
