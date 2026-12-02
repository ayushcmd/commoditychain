import type {ReactNode} from "react";
import {pageMetadata} from "@/lib/seo";
export const metadata=pageMetadata("/map");
export default function Layout({children}:{children:ReactNode}){return children;}
