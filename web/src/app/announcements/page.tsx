import type { Metadata } from "next";
import { LogoMark } from "@/components/icons";
import { Corners, Empty, Main, PageHeader } from "@/components/page";
import { Rail } from "@/components/rail";
import { PostList } from "@/components/post";
import { getMe } from "@/server/auth";
import { officialAccount, officialPosts } from "@/server/queries";
import Link from "next/link";
import { SITE } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Announcements" };

export default async function Announcements() {
  const me = await getMe();
  const [account, posts] = await Promise.all([officialAccount(), officialPosts(me?.id ?? null)]);
  return (
    <>
      <Main>
        <PageHeader title="Announcements" sub={`Official updates from the ${SITE.name} team`} />
        {account && (
          <section className="panel mx-4 my-4 flex items-center gap-3.5 p-4 sm:mx-5">
            <Corners />
            <span className="grid h-[52px] w-[52px] flex-none place-items-center rounded-full bg-parchment">
              <LogoMark size={26} color="#000000" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-2">
                <b className="text-[17px]">{SITE.name}</b>
                <span className="mono bg-accent px-1.5 text-[9.5px] font-bold text-on-accent">Official</span>
              </span>
              <span className="mono truncate text-[11.5px] text-muted">@{account.handle} · product news, payouts and events</span>
            </span>
            <Link href={`/u/${account.handle}`} className="btn btn-on">
              Follow
            </Link>
          </section>
        )}
        <div className="border-t border-line" />
        {posts.length ? <PostList posts={posts} /> : <Empty title="No announcements yet" />}
      </Main>
      <Rail />
    </>
  );
}
