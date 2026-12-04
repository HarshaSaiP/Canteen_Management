export function GET(request) {
  return Response.json({
    ok: true,
    message: "Nested API is working",
    path: new URL(request.url).pathname
  })
}
