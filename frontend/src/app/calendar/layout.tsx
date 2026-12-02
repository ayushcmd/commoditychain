import type {ReactNode} from "react";
import {pageMetadata} from "@/lib/seo";
export const metadata=pageMetadata("/calendar");
export default function Layout({children}:{children:ReactNode}){return children;}
