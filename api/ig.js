export default async function handler(req, res) {
  const SESSION_ID = process.env.IG_SESSION_ID;
  if (!SESSION_ID) {
    return res.status(500).json({ error: 'IG_SESSION_ID belum diatur di Environment Variables Vercel.' });
  }

  const { action, username, userId, type, maxId } = req.query;

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Linux; Android 12; Redmi Note 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
    'x-ig-app-id': '936619743392459',
    'x-requested-with': 'XMLHttpRequest',
    'Cookie': `sessionid=${SESSION_ID};`,
    'Accept': '*/*'
  };

  try {
    // 1. Ambil ID & info profil dari username
    if (action === 'profile') {
      if (!username) return res.status(400).json({ error: 'Username wajib diisi.' });

      const url = `https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`;
      const response = await fetch(url, { headers });

      if (response.status === 404) return res.status(404).json({ error: `Username @${username} tidak ditemukan.` });
      if (response.status === 401 || response.status === 403) return res.status(401).json({ error: 'Sesi akun tumbal kedaluwarsa. Perbarui IG_SESSION_ID di Vercel.' });
      if (response.status === 429) return res.status(429).json({ error: 'Terkena rate limit Instagram. Coba beberapa menit lagi.' });
      if (!response.ok) return res.status(response.status).json({ error: `Gagal mengambil profil (HTTP ${response.status})` });

      const json = await response.json();
      const user = json?.data?.user;
      if (!user) return res.status(404).json({ error: 'Data profil tidak tersedia.' });

      return res.status(200).json({
        id: user.id,
        username: user.username,
        full_name: user.full_name || '-',
        is_private: user.is_private,
        followed_by_viewer: user.followed_by_viewer,
        followers_count: user.edge_followed_by?.count || 0,
        following_count: user.edge_follow?.count || 0
      });
    }

    // 2. Ambil 1 batch daftar following atau followers (maks 100 per request)
    if (action === 'list') {
      if (!userId || !['following', 'followers'].includes(type)) {
        return res.status(400).json({ error: 'Parameter userId atau type tidak valid.' });
      }

      let url = `https://www.instagram.com/api/v1/friendships/${encodeURIComponent(userId)}/${type}/?count=100`;
      if (maxId) url += `&max_id=${encodeURIComponent(maxId)}`;

      const response = await fetch(url, { headers });
      if (response.status === 429) return res.status(429).json({ error: 'Rate limit Instagram terdeteksi.' });
      if (!response.ok) return res.status(response.status).json({ error: `Gagal mengambil daftar ${type} (HTTP ${response.status})` });

      const data = await response.json();
      const users = (data.users || []).map((u) => ({
        username: u.username,
        full_name: u.full_name || '-'
      }));

      return res.status(200).json({
        users,
        next_max_id: data.next_max_id || null
      });
    }

    return res.status(400).json({ error: 'Parameter action tidak dikenal.' });
  } catch (err) {
    return res.status(500).json({ error: `Server error: ${err.message}` });
  }
}
