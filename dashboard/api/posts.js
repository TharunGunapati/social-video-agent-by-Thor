export default async function handler(req, res) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) {
    res.status(500).json({ error: "Add SUPABASE_URL and SUPABASE_KEY in Vercel." });
    return;
  }

  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const [postsResponse, featuresResponse] = await Promise.all([
    fetch(
      `${url}/rest/v1/posts?select=id,script,caption,video_url,platform,status,created_at,feature_id&order=created_at.desc&limit=40`,
      { headers }
    ),
    fetch(
      `${url}/rest/v1/features?select=id,title,status,created_at&order=created_at.desc&limit=40`,
      { headers }
    ),
  ]);

  const posts = await postsResponse.json();
  const features = await featuresResponse.json();
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ posts, features });
}
