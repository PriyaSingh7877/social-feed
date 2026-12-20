const mongoose = require('mongoose')

const commentSchema = new mongoose.Schema({
  username: { type: String, required: true },
  text: { type: String, required: true, trim: true },
  date: { type: Date, default: Date.now },
})

const postSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  authorName: { type: String, required: true },
  text: { type: String, trim: true, default: '' },
  image: { type: String, trim: true, default: '' },
  likes: { type: [String], default: [] },
  comments: { type: [commentSchema], default: [] },
  createdAt: { type: Date, default: Date.now },
})

module.exports = mongoose.model('Post', postSchema)