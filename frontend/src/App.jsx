import { useState, useEffect } from 'react'
import {
  AppBar, Toolbar, Typography, Button, Container, Card, CardContent,
  TextField, Box, Stack, Alert, Avatar, Pagination, CircularProgress, Divider,
} from '@mui/material'

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

function App() {
  const [token, setToken] = useState(localStorage.getItem('token') || '')
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('user') || 'null'))
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [posts, setPosts] = useState([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [text, setText] = useState('')
  const [image, setImage] = useState('')
  const [commentText, setCommentText] = useState({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const logout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    setToken('')
    setUser(null)
  }

  const request = async (path, options = {}) => {
    const res = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
    const data = await res.json().catch(() => ({}))
    if (res.status === 401 && token) logout()
    if (!res.ok) throw new Error(data.message || 'Something went wrong')
    return data
  }

  const loadPosts = async (p = page) => {
    try {
      setLoading(true)
      const data = await request(`/posts?page=${p}&limit=5`)
      setPosts(data.posts)
      setTotalPages(data.totalPages)
    } catch (err) {
      setError('Could not load posts. The server may be waking up, try again in a minute.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPosts(page)
  }, [page])

  const submitAuth = async () => {
    try {
      const path = mode === 'login' ? '/auth/login' : '/auth/register'
      const body =
        mode === 'login' ? { email: form.email, password: form.password } : form
      const data = await request(path, { method: 'POST', body: JSON.stringify(body) })
      localStorage.setItem('token', data.token)
      localStorage.setItem('user', JSON.stringify(data.user))
      setToken(data.token)
      setUser(data.user)
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }

  const createPost = async () => {
    try {
      await request('/posts', { method: 'POST', body: JSON.stringify({ text, image }) })
      setText('')
      setImage('')
      setError('')
      if (page === 1) loadPosts(1)
      else setPage(1)
    } catch (err) {
      setError(err.message)
    }
  }

  const updatePost = (updated) =>
    setPosts(posts.map((p) => (p._id === updated._id ? updated : p)))

  const like = async (id) => {
    try {
      updatePost(await request(`/posts/${id}/like`, { method: 'PUT' }))
    } catch (err) {
      setError(err.message)
    }
  }

  const addComment = async (id) => {
    const t = (commentText[id] || '').trim()
    if (!t) return
    try {
      updatePost(
        await request(`/posts/${id}/comments`, {
          method: 'POST',
          body: JSON.stringify({ text: t }),
        })
      )
      setCommentText({ ...commentText, [id]: '' })
    } catch (err) {
      setError(err.message)
    }
  }

  const deletePost = async (id) => {
    try {
      await request(`/posts/${id}`, { method: 'DELETE' })
      setPosts(posts.filter((p) => p._id !== id))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f4f6f8' }}>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>Social Feed</Typography>
          {user && (
            <>
              <Typography sx={{ mr: 2 }}>Hi, {user.name}</Typography>
              <Button color="inherit" onClick={logout}>Logout</Button>
            </>
          )}
        </Toolbar>
      </AppBar>

      <Container maxWidth="sm" sx={{ py: 3 }}>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}

        {!token ? (
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                {mode === 'login' ? 'Login' : 'Create account'}
              </Typography>
              <Stack spacing={2}>
                {mode === 'register' && (
                  <TextField label="Name" value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })} />
                )}
                <TextField label="Email" value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })} />
                <TextField label="Password" type="password" value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })} />
                <Button variant="contained" onClick={submitAuth}>
                  {mode === 'login' ? 'Login' : 'Sign up'}
                </Button>
                <Button onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
                  {mode === 'login' ? 'New here? Sign up' : 'Have an account? Login'}
                </Button>
              </Stack>
            </CardContent>
          </Card>
        ) : (
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Stack spacing={2}>
                <TextField label="What's on your mind?" multiline minRows={2}
                  value={text} onChange={(e) => setText(e.target.value)} />
                <TextField label="Image URL (optional)" value={image}
                  onChange={(e) => setImage(e.target.value)} />
                <Button variant="contained" onClick={createPost}>Post</Button>
              </Stack>
            </CardContent>
          </Card>
        )}

        {loading && <Box textAlign="center" py={2}><CircularProgress /></Box>}

        <Stack spacing={2}>
          {posts.map((p) => {
            const liked = user && p.likes.includes(user.name)
            return (
              <Card key={p._id}>
                <CardContent>
                  <Stack direction="row" spacing={1.5} alignItems="center" mb={1}>
                    <Avatar>{p.authorName.charAt(0).toUpperCase()}</Avatar>
                    <Box>
                      <Typography fontWeight={600}>{p.authorName}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {new Date(p.createdAt).toLocaleString()}
                      </Typography>
                    </Box>
                    {user && p.author === user.id && (
                      <Button size="small" color="error" sx={{ ml: 'auto' }}
                        onClick={() => deletePost(p._id)}>
                        Delete
                      </Button>
                    )}
                  </Stack>

                  {p.text && <Typography sx={{ mb: 1 }}>{p.text}</Typography>}
                  {p.image && (
                    <Box component="img" src={p.image} alt=""
                      onError={(e) => { e.target.style.display = 'none' }}
                      sx={{ width: '100%', borderRadius: 2, mb: 1 }} />
                  )}

                  <Stack direction="row" spacing={2} alignItems="center">
                    <Button size="small" variant={liked ? 'contained' : 'outlined'}
                      disabled={!token} onClick={() => like(p._id)}>
                      ♥ {p.likes.length}
                    </Button>
                    <Typography variant="body2">💬 {p.comments.length}</Typography>
                  </Stack>

                  {p.likes.length > 0 && (
                    <Typography variant="caption" color="text.secondary">
                      Liked by: {p.likes.join(', ')}
                    </Typography>
                  )}

                  <Divider sx={{ my: 1.5 }} />
                  {p.comments.map((c, i) => (
                    <Typography key={i} variant="body2" sx={{ mb: 0.5 }}>
                      <b>{c.username}:</b> {c.text}
                    </Typography>
                  ))}

                  {token && (
                    <Stack direction="row" spacing={1} mt={1}>
                      <TextField size="small" fullWidth placeholder="Write a comment..."
                        value={commentText[p._id] || ''}
                        onChange={(e) =>
                          setCommentText({ ...commentText, [p._id]: e.target.value })
                        } />
                      <Button variant="outlined" onClick={() => addComment(p._id)}>Send</Button>
                    </Stack>
                  )}
                </CardContent>
              </Card>
            )
          })}
          {!loading && posts.length === 0 && (
            <Typography textAlign="center" color="text.secondary">No posts yet.</Typography>
          )}
        </Stack>

        {totalPages > 1 && (
          <Box display="flex" justifyContent="center" mt={3}>
            <Pagination count={totalPages} page={page} onChange={(e, v) => setPage(v)} />
          </Box>
        )}
      </Container>
    </Box>
  )
}

export default App