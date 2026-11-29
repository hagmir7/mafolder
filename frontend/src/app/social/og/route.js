import { ImageResponse } from "next/og";

export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    (
      <div tw="flex h-full w-full flex-col justify-between bg-slate-50 p-16 text-slate-900">
        <div tw="flex items-center text-5xl font-bold">
          <div tw="mr-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-600 text-white">
            M
          </div>
          MaFolder.
        </div>
        <div tw="flex flex-col">
          <div tw="flex text-7xl font-bold leading-tight">
            Private file sharing,
          </div>
          <div tw="flex text-7xl font-bold leading-tight text-violet-600">
            made simple.
          </div>
        </div>
        <div tw="flex text-3xl text-slate-600">
          Upload files. Share a link. Stay in control.
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
