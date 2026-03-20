{
  name: String, // ex: "Prusa i3 MK3 - 1"
  status: { type: String, enum: ['idle', 'printing', 'error'], default: 'idle' },
  currentTeam: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' },
  estimatedEndTime: Date,
  lastLog: String,
  logs: [{
    message: String,
    timestamp: { type: Date, default: Date.now }
  }]
}