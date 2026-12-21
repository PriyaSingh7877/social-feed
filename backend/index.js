const dns = require('node:dns')
dns.setServers(['8.8.8.8', '8.8.4.4'])

require('dotenv').config()
const express = require('express')
const mongoose = require('mongoose')
const cors = require('cors')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const User = require('./models/User')
const Post = require('./models/Post')

const app = express()
app.use(cors())
app.use(express.json())

// ---------- AUTH MIDDLEWARE ----------
const auth = async (req, res, next) => {
  try {
    const header = req.headers.authorization || ''
    if (!header.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Not authorised' })
    }
    const decoded = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET)
    const user = await User.findById(decoded.id).select('-password')
    if (!user) {
      return res.status(401).json({ message: 'Not authorised' })
    }
    req.user = user
    next()
  } catch (err) {
    res.status(401).json({ message: 'Not authorised' })
  }
}

const makeToken = (user) =>
  jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' })

// ---------- AUTH ROUTES ----------
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body
    if (!name || !name.trim() || !email || !email.trim() || !password) {
      return res.status(400).json({ message: 'Name, email and password are required' })
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' })
    }
    const existing = await User.findOne({ email: email.trim().toLowerCase() })
    if (existing) {
      return res.status(400).json({ message: 'Email already registered' })
    }
    const hashed = await bcrypt.hash(password, 10)
    const user = await User.create({ name: name.trim(), email, password: hashed })
    res.status(201).json({
      token: makeToken(user),
      user: { id: user._id, name: user.name, email: user.email },
    })
  } catch (err) {
    console.log(err.message)
    res.status(500).json({ message: 'Server error' })
  }
})

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body
    if (!email || !email.trim() || !password) {
      return res.status(400).json({ message: 'Email and password are required' })
    }
    const user = await User.findOne({ email: email.trim().toLowerCase() })
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' })
    }
    const match = await bcrypt.compare(password, user.password)
    if (!match) {
      return res.status(401).json({ message: 'Invalid email or password' })
    }
    res.json({
      token: makeToken(user),
      user: { id: user._id, name: user.name, email: user.email },
    })
  } catch (err) {
    console.log(err.message)
    res.status(500).json({ message: 'Server error' })
  }
})

app.get('/api/auth/me', auth, (req, res) => {
  res.json({ id: req.user._id, name: req.user.name, email: req.user.email })
})

// ---------- POSTS ----------
// Public feed with pagination: /api/posts?page=1&limit=10
app.get('/api/posts', async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1)
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 50)

    const total = await Post.countDocuments()
    const posts = await Post.find()
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)

    res.json({ posts, page, totalPages: Math.ceil(total / limit) })
  } catch (err) {
    res.status(500).json({ message: 'Server error' })
  }
})

// Create a post: text, image URL, or both (at least one)
app.post('/api/posts', auth, async (req, res) => {
  try {
    const text = (req.body.text || '').trim()
    const image = (req.body.image || '').trim()

    if (!text && !image) {
      return res.status(400).json({ message: 'Add some text or an image' })
    }
    if (text.length > 1000) {
      return res.status(400).json({ message: 'Text is too long (max 1000 characters)' })
    }
    if (image && !/^https?:\/\//i.test(image)) {
      return res.status(400).json({ message: 'Image must be a valid http(s) URL' })
    }

    const post = await Post.create({
      author: req.user._id,
      authorName: req.user.name,
      text,
      image,
    })
    res.status(201).json(post)
  } catch (err) {
    console.log(err.message)
    res.status(500).json({ message: 'Server error' })
  }
})

// Like / unlike (toggle). Saves the username of the person who liked.
app.put('/api/posts/:id/like', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid post id' })
    }
    const post = await Post.findById(req.params.id)
    if (!post) {
      return res.status(404).json({ message: 'Post not found' })
    }

    const name = req.user.name
    if (post.likes.includes(name)) {
      post.likes = post.likes.filter((n) => n !== name)
    } else {
      post.likes.push(name)
    }
    await post.save()
    res.json(post)
  } catch (err) {
    console.log(err.message)
    res.status(500).json({ message: 'Server error' })
  }
})

// Add a comment. Saves the username of the commenter.
app.post('/api/posts/:id/comments', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid post id' })
    }
    const text = (req.body.text || '').trim()
    if (!text) {
      return res.status(400).json({ message: 'Comment cannot be empty' })
    }
    if (text.length > 500) {
      return res.status(400).json({ message: 'Comment is too long (max 500 characters)' })
    }

    const post = await Post.findById(req.params.id)
    if (!post) {
      return res.status(404).json({ message: 'Post not found' })
    }

    post.comments.push({ username: req.user.name, text })
    await post.save()
    res.status(201).json(post)
  } catch (err) {
    console.log(err.message)
    res.status(500).json({ message: 'Server error' })
  }
})

// Delete own post
app.delete('/api/posts/:id', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid post id' })
    }
    const post = await Post.findById(req.params.id)
    if (!post) {
      return res.status(404).json({ message: 'Post not found' })
    }
    if (String(post.author) !== String(req.user._id)) {
      return res.status(403).json({ message: 'You can delete only your own posts' })
    }
    await post.deleteOne()
    res.json({ message: 'Post deleted' })
  } catch (err) {
    console.log(err.message)
    res.status(500).json({ message: 'Server error' })
  }
})

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log('MongoDB connected')
    app.listen(process.env.PORT, () => console.log('Server running'))
  })
  .catch((err) => console.log('MongoDB error:', err.message))