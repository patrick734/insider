import "server-only";
import { createRemoteJWKSet, jwtVerify } from "jose";

/**
 * X (Twitter) identity and follow checks.
 *
 * Identity: Privy's identity token (signed by Privy, checked against the app's public keys) lists the accounts a
 * person linked, including X with its user id and handle. Confirm the claim shape against the live Privy app.
 *
 * Follow check and account age/followers need the X API (X_BEARER_TOKEN). Without it, follows stay "pending" and
 * never count as verified, as the plan says.
 */
export type XAccount = { id: string; username: string; picture: string | null; name: string | null };

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

export type PrivyLinked = { type: string; subject?: string; username?: string; address?: string; chain_type?: string; profile_picture_url?: string | null; name?: string | null };

/** The accounts a person linked in Privy, from an identity token Privy signed for this app (null if it doesn't check out). */
export async function privyLinkedAccounts(idToken: string, accessToken?: string | null): Promise<PrivyLinked[] | null> {
  const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  if (!appId) return null;
  jwks ??= createRemoteJWKSet(new URL(`https://auth.privy.io/api/v1/apps/${appId}/jwks.json`));
  if (idToken) {
    try {
      const { payload } = await jwtVerify(idToken, jwks, { issuer: "privy.io", audience: appId });
      const raw = payload.linked_accounts;
      const accounts = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (Array.isArray(accounts)) return accounts as PrivyLinked[];
    } catch {
      // fall through to the access token
    }
  }
  // Without an identity token: the access token says who the Privy user is, and Privy's API (with the app secret)
  // lists their linked accounts.
  const secret = process.env.PRIVY_APP_SECRET;
  if (!accessToken || !secret) return null;
  try {
    const { payload } = await jwtVerify(accessToken, jwks, { issuer: "privy.io", audience: appId });
    if (!payload.sub) return null;
    const r = await fetch(`https://auth.privy.io/api/v1/users/${encodeURIComponent(payload.sub)}`, {
      headers: { authorization: `Basic ${Buffer.from(`${appId}:${secret}`).toString("base64")}`, "privy-app-id": appId },
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) {
      console.warn(`[privy] user lookup failed: ${r.status}`);
      return null;
    }
    const u = (await r.json()) as { linked_accounts?: PrivyLinked[] };
    return Array.isArray(u.linked_accounts) ? u.linked_accounts : [];
  } catch {
    return null;
  }
}

export async function xFromPrivyToken(idToken: string, accessToken?: string | null): Promise<XAccount | null> {
  const x = (await privyLinkedAccounts(idToken, accessToken))?.find((a) => a.type === "twitter_oauth");
  return x?.subject && x.username ? { id: x.subject, username: x.username, picture: x.profile_picture_url ?? null, name: x.name ?? null } : null;
}

/** `eligible`: the X account passes the age and follower floor (null when X couldn't be asked). */
export type XCheck = { status: "verified" | "pending" | "failed"; reason?: string; followers?: number; createdAt?: string; eligible?: boolean | null };

const API = "https://api.x.com/2";

async function x<T>(path: string): Promise<T | null> {
  const token = process.env.X_BEARER_TOKEN;
  if (!token) return null;
  const r = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!r?.ok) return null;
  return (await r.json()) as T;
}

/** Public X details for a profile (followers, account age, bio, banner). Null without X API access or if X can't be reached. */
export async function xDetails(userId: string): Promise<{ followers: number; createdAt: string; bio: string | null; banner: string | null } | null> {
  const id = encodeURIComponent(userId);
  const r = await x<{ data?: { created_at: string; description?: string; public_metrics: { followers_count: number } } }>(`/users/${id}?user.fields=created_at,description,public_metrics`);
  if (!r?.data) return null;
  // The banner field isn't on every API plan: asked for separately, so its absence never loses the rest.
  const b = await x<{ data?: { profile_banner_url?: string } }>(`/users/${id}?user.fields=profile_banner_url`);
  return {
    followers: r.data.public_metrics.followers_count,
    createdAt: r.data.created_at,
    bio: r.data.description?.trim() || null,
    banner: b?.data?.profile_banner_url ?? null,
  };
}

/** Account age and follower floor, then whether they follow the project account. */
export async function checkX(userId: string, projectHandle: string, minDays: number, minFollowers: number): Promise<XCheck> {
  if (!process.env.X_BEARER_TOKEN) return { status: "pending", reason: "Follow checks start once X API access is set up." };
  const me = await x<{ data?: { created_at: string; public_metrics: { followers_count: number } } }>(`/users/${userId}?user.fields=created_at,public_metrics`);
  if (!me?.data) return { status: "pending", reason: "Couldn't reach X right now. Try again in a minute." };
  const createdAt = me.data.created_at;
  const followers = me.data.public_metrics.followers_count;
  if (Date.now() - new Date(createdAt).getTime() < minDays * 86_400_000)
    return { status: "failed", reason: `X accounts need to be at least ${minDays} days old.`, followers, createdAt, eligible: false };
  if (followers < minFollowers) return { status: "failed", reason: `X accounts need at least ${minFollowers} followers.`, followers, createdAt, eligible: false };

  const project = await x<{ data?: { id: string } }>(`/users/by/username/${projectHandle}`);
  if (!project?.data) return { status: "pending", reason: "Couldn't reach X right now. Try again in a minute.", followers, createdAt, eligible: true };
  // Walk the member's follow list (most people follow a few thousand accounts at most).
  let next: string | undefined;
  for (let page = 0; page < 5; page++) {
    const res = await x<{ data?: { id: string }[]; meta?: { next_token?: string } }>(`/users/${userId}/following?max_results=1000${next ? `&pagination_token=${next}` : ""}`);
    if (!res) return { status: "pending", reason: "Couldn't reach X right now. Try again in a minute.", followers, createdAt, eligible: true };
    if (res.data?.some((u) => u.id === project.data!.id)) return { status: "verified", followers, createdAt, eligible: true };
    next = res.meta?.next_token;
    if (!next) break;
  }
  return { status: "failed", reason: `We couldn't find @${projectHandle} in your follows yet. Follow, wait a moment, then check again.`, followers, createdAt, eligible: true };
}

/** A post id from a post link (x.com/name/status/123…) or a bare id. */
export const postIdFrom = (v: string | undefined | null) => (v ? (v.match(/status(?:es)?\/(\d{5,25})/)?.[1] ?? (/^\d{5,25}$/.test(v.trim()) ? v.trim() : null)) : null);

let pinnedCache: { id: string | null; at: number } | null = null;

/** The post the X tasks are about: X_PINNED_POST (a link or id) if set, else the project account's pinned post (cached 10 min). */
export async function pinnedPostId(projectHandle: string): Promise<string | null> {
  const fixed = postIdFrom(process.env.X_PINNED_POST);
  if (fixed) return fixed;
  if (pinnedCache && Date.now() - pinnedCache.at < 600_000) return pinnedCache.id;
  const r = await x<{ data?: { pinned_tweet_id?: string } }>(`/users/by/username/${encodeURIComponent(projectHandle)}?user.fields=pinned_tweet_id`);
  // Keep the last good answer if X can't be reached.
  if (r || !pinnedCache) pinnedCache = { id: r?.data?.pinned_tweet_id ?? pinnedCache?.id ?? null, at: Date.now() };
  return pinnedCache.id;
}

export type XEngagement = { like: boolean; reply: boolean; repost: boolean; quote: boolean };

/**
 * What this X account has done with a post, from its own latest 100 posts (replies, reposts and quotes show up there
 * with what they point at) and its latest 100 likes. Null without X API access or if X can't be reached.
 */
export async function checkEngagement(userId: string, postId: string): Promise<XEngagement | null> {
  const id = encodeURIComponent(userId);
  type Ref = { type: "retweeted" | "quoted" | "replied_to"; id: string };
  const [posts, likes] = await Promise.all([
    x<{ data?: { id: string; referenced_tweets?: Ref[] }[] }>(`/users/${id}/tweets?max_results=100&tweet.fields=referenced_tweets`),
    x<{ data?: { id: string }[] }>(`/users/${id}/liked_tweets?max_results=100`),
  ]);
  if (!posts && !likes) return null;
  const refs = (posts?.data ?? []).flatMap((t) => t.referenced_tweets ?? []).filter((r) => r.id === postId);
  return {
    like: Boolean(likes?.data?.some((t) => t.id === postId)),
    reply: refs.some((r) => r.type === "replied_to"),
    repost: refs.some((r) => r.type === "retweeted"),
    quote: refs.some((r) => r.type === "quoted"),
  };
}

/** What X's public embed endpoint says about a post: who wrote it and what it replies to or quotes. */
export type PublicPost = { authorId: string | null; authorHandle: string | null; replyTo: string | null; quotes: string | null };

/**
 * Look up one public post without the X API, through the free endpoint X's own embedded posts load from (no key
 * needed). It isn't an official API, so it can change; callers treat null as "couldn't check right now".
 */
export async function publicPost(postId: string): Promise<PublicPost | null> {
  if (!/^\d{5,25}$/.test(postId)) return null;
  const token = ((Number(postId) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
  const r = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${postId}&lang=en&token=${token}`, {
    signal: AbortSignal.timeout(10_000),
    headers: { accept: "application/json" },
  }).catch(() => null);
  if (!r?.ok) return null;
  const j = (await r.json().catch(() => null)) as {
    __typename?: string;
    user?: { id_str?: string; screen_name?: string };
    in_reply_to_status_id_str?: string;
    quoted_tweet?: { id_str?: string };
  } | null;
  if (!j || (j.__typename && j.__typename !== "Tweet")) return null;
  return {
    authorId: j.user?.id_str ?? null,
    authorHandle: j.user?.screen_name ?? null,
    replyTo: j.in_reply_to_status_id_str ?? null,
    quotes: j.quoted_tweet?.id_str ?? null,
  };
}

/** True when the X API can be used (a bearer token is set). Without it, follow, like and repost are taken on trust. */
export const xApiEnabled = () => Boolean(process.env.X_BEARER_TOKEN);
