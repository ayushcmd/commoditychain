import { ImageResponse } from "next/og";

// A generic branded share card; deliberately no live prices, remote images or fonts.
export const dynamic="force-static";
export function GET(){
  return new ImageResponse(
    <div style={{width:"100%",height:"100%",display:"flex",flexDirection:"column",justifyContent:"space-between",backgroundColor:"#101820",color:"#f4f7fa",padding:70}}>
      <div style={{display:"flex",alignItems:"center",gap:18,fontSize:30}}>
        <div style={{display:"flex",width:48,height:48,alignItems:"center",justifyContent:"center",backgroundColor:"#ef8d29",color:"#101820",borderRadius:10,fontWeight:700}}>C</div>
        <div style={{display:"flex",fontWeight:700}}>CommodityChain</div>
      </div>
      <div style={{display:"flex",flexDirection:"column",maxWidth:1040}}>
        <div style={{display:"flex",fontSize:66,fontWeight:700,lineHeight:1.12}}>Commodity market intelligence</div>
        <div style={{display:"flex",fontSize:30,color:"#cbd5e1",marginTop:26}}>Energy and metals research · Source-labeled data</div>
      </div>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",borderTop:"2px solid #475569",paddingTop:25,fontSize:24,color:"#cbd5e1"}}>
        <div style={{display:"flex"}}>Historical analysis · Economic snapshots</div>
        <div style={{display:"flex",color:"#ffb366"}}>RESEARCH</div>
      </div>
    </div>,{width:1200,height:630});
}
