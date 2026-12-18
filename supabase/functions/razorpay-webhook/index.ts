Deno.serve((req) => {
  console.log("PING", req.method, new Date().toISOString());
  return new Response("OK");
});
