import { useState } from 'react';
import { Grid, Paper, TextField, Button, Typography, Stack, Alert, Link as MuiLink, CircularProgress } from '@mui/material';
import axios from 'axios';

const API_BASE = import.meta.env.VITE_BACKEND_URL || 'http://localhost:4000';

function UrlForm({ index, onResult }) {
  const [url, setUrl] = useState('');
  const [validity, setValidity] = useState('');
  const [shortcode, setShortcode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const validate = () => {
    try {
      const u = new URL(url);
      if (!/^https?:$/.test(u.protocol)) throw new Error('Invalid protocol');
    } catch {
      setError('Enter a valid http(s) URL');
      return false;
    }
    if (validity && !/^\d+$/.test(validity)) {
      setError('Validity must be an integer (minutes)');
      return false;
    }
    if (shortcode && !/^[a-zA-Z0-9]{4,12}$/.test(shortcode)) {
      setError('Shortcode must be 4-12 alphanumeric');
      return false;
    }
    setError('');
    return true;
  };

  const submit = async () => {
    if (!validate()) return;
    const normalizedUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    const payload = { url: normalizedUrl };
    if (validity) payload.validity = parseInt(validity, 10);
    if (shortcode) payload.shortcode = shortcode;
    try {
      setLoading(true);
      const { data } = await axios.post(`${API_BASE}/shortUrls`, payload);
      const res = { ...data, originalUrl: normalizedUrl };
      setResult(res);
      onResult(res);
      setError('');
    } catch (e) {
      setError(e?.response?.data?.error || 'Failed to shorten URL');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Paper sx={{ p: 2 }}>
      <Stack spacing={2}>
        <Typography variant="h6">URL #{index + 1}</Typography>
        <TextField label="Original URL" value={url} onChange={(e) => setUrl(e.target.value)} fullWidth />
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={4}>
            <TextField label="Validity (minutes)" value={validity} onChange={(e) => setValidity(e.target.value)} fullWidth />
          </Grid>
          <Grid item xs={12} md={4}>
            <TextField label="Custom Shortcode" value={shortcode} onChange={(e) => setShortcode(e.target.value)} fullWidth />
          </Grid>
          <Grid item xs={12} md={4}>
            <Button variant="contained" onClick={submit} fullWidth disabled={loading}>
              {loading ? <CircularProgress size={20} sx={{ color: 'white' }} /> : 'Shorten'}
            </Button>
          </Grid>
        </Grid>
        {error && <Alert severity="error">{error}</Alert>}
        {result && (
          <Paper variant="outlined" sx={{ p: 2, bgcolor: 'background.default' }}>
            <Stack spacing={1}>
              <Typography variant="subtitle1">Result</Typography>
              <Typography>
                <strong>Short URL:</strong>{' '}
                <MuiLink href={result.shortLink} target="_blank" rel="noreferrer">
                  {result.shortLink}
                </MuiLink>
              </Typography>
              <Typography><strong>Expires:</strong> {new Date(result.expiry).toLocaleString()}</Typography>
              <Typography><strong>Original:</strong> {result.originalUrl}</Typography>
              <Button
                size="small"
                variant="outlined"
                onClick={() => navigator.clipboard?.writeText(result.shortLink)}
                sx={{ alignSelf: 'start' }}
              >
                Copy short URL
              </Button>
            </Stack>
          </Paper>
        )}
      </Stack>
    </Paper>
  );
}

export default function ShortenerPage() {
  const [results, setResults] = useState([]);

  const handleResult = (res) => {
    setResults((prev) => [{ ...res }, ...prev]);
    const hist = JSON.parse(localStorage.getItem('short-history') || '[]');
    hist.unshift(res);
    localStorage.setItem('short-history', JSON.stringify(hist.slice(0, 100)));
  };

  const forms = new Array(5).fill(0);

  return (
    <Stack spacing={3}>
      <Typography variant="h5">Shorten up to 5 URLs</Typography>
      {forms.map((_, i) => (
        <UrlForm key={i} index={i} onResult={handleResult} />
      ))}
    </Stack>
  );
}
