// Retired: Kakao Local API response data must not be accumulated in Balletmate storage.
const json=(body:unknown,status=410)=>new Response(JSON.stringify(body),{
  status,
  headers:{"Content-Type":"application/json","Cache-Control":"no-store"},
});

Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response("ok",{status:204,headers:{
    "Access-Control-Allow-Origin":"*",
    "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-crawl-secret",
  }});
  return json({
    error:"Kakao Local 자동 수집 작업은 정책 준수를 위해 비활성화되었습니다.",
    code:"KAKAO_DISCOVERY_RETIRED",
  });
});
