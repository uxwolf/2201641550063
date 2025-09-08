import { useEffect, useState } from 'react';
import { Paper, Typography, Stack } from '@mui/material';
import axios from 'axios';

const API_BASE = import.meta.env.VITE_BACKEND_URL || 'http://localhost:4000';

export default function StatsPage() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    const hist = JSON.parse(localStorage.getItem('short-history') || '[]');
    async function load() {
      const enriched = await Promise.all(hist.map(async (h) => {
        try {
          const sc = new URL(h.shortLink).pathname.replace('/', '');
          const { data } = await axios.get(`${API_BASE}/shortUrls/${sc}`);
          return { ...data, shortLink: h.shortLink };
        } catch {
          return { error: true, ...h };
        }
      }));
      setItems(enriched);
    }
    load();
  }, []);

  return (
    <Stack spacing={2}>
      <Typography variant="h5">Statistics</Typography>
      {items.map((it, idx) => (
        <Paper key={idx} sx={{ p: 2 }}>
          <Typography><strong>Short URL:</strong> <a href={it.shortLink} target="_blank" rel="noreferrer">{it.shortLink}</a></Typography>
          {it.error ? (
            <Typography color="error">Failed to load stats</Typography>
          ) : (
            <>
              <Typography><strong>Original:</strong> {it.originalUrl}</Typography>
              <Typography><strong>Created:</strong> {new Date(it.createdAt).toLocaleString()}</Typography>
              <Typography><strong>Expires:</strong> {new Date(it.expiry).toLocaleString()}</Typography>
              <Typography><strong>Total Clicks:</strong> {it.totalClicks}</Typography>
              {it.clicks?.length > 0 && (
                <div>
                  <Typography variant="subtitle1">Clicks</Typography>
                  {it.clicks.map((c, i) => (
                    <Typography key={i} sx={{ ml: 2 }}>
                      {new Date(c.timestamp).toLocaleString()} — {c.referrer || 'direct'} — {c.geo ? `${c.geo.city || ''} ${c.geo.region || ''} ${c.geo.country || ''}`.trim() : 'unknown'}
                    </Typography>
                  ))}
                </div>
              )}
            </>
          )}
        </Paper>
      ))}
    </Stack>
  );
}
