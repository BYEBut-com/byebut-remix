# 📹 Video Recording Guide (Task T4.1)

**Purpose**: Create 5-10 minute polished product demo video for sales, marketing, and investor use  
**Duration**: 5-10 minutes (final video)  
**Format**: MP4, 1920x1080, optimized for web  
**Deadline**: 31 August 2026  
**Status**: ✅ **GUIDE READY**

---

## 🎬 Recording Plan

### What to Record

**Scenario 1: Quick Demo** (5 min)

```
1. Landing page tour (1 min)
2. Device registration (1 min)
3. Real-time heartbeat (1 min)
4. RLS security demo (1 min)
5. Q&A or call-to-action (1 min)
```

**Scenario 2: Full Demo** (10 min)

```
Add depth to each section:
- Landing page: Features tour + pricing
- Registration: Form walkthrough + success response
- Heartbeat: Multiple devices, performance metrics
- RLS: Two users, data isolation proof
- Storage mode: All three options explained
- Dashboard: Full feature tour
- Q&A: Addressing common questions
```

### Setup Checklist

**Hardware**:

- [ ] Computer with screen 1920x1080 minimum
- [ ] External microphone (USB or wireless)
- [ ] Quiet room (minimize background noise)
- [ ] Good lighting (if recording face)
- [ ] Stable internet (test speedtest before)

**Software**:

- [ ] OBS Studio (free, open source) OR
- [ ] ScreenFlow (Mac, $129) OR
- [ ] Camtasia (Windows/Mac, $159) OR
- [ ] Kapwing (web-based, free)

**Backup**:

- [ ] Backup recording on phone (just in case)
- [ ] Script printed or visible
- [ ] Demo environment pre-tested

---

## 📝 Recording Workflow

### Step 1: Prepare Environment

```bash
# Close unnecessary apps (frees RAM, reduces lag)
# - Email clients
# - Chat apps
# - Background processes

# Open only:
# - Browser (full screen)
# - Recording software
# - Notes app (on 2nd monitor if available)
```

### Step 2: Configure Recording Settings

**OBS Studio Setup**:

```
Settings > Output > Recording:
  - Format: MP4
  - Video Bitrate: 10000 kbps (good quality)
  - Audio Bitrate: 192 kbps
  - Encoder: Hardware (NVIDIA/AMD) or x264

Settings > Video:
  - Base Resolution: 1920x1080
  - Output Resolution: 1920x1080
  - FPS: 30

Settings > Audio:
  - Sample Rate: 44.1 kHz
  - Channels: Stereo

Sources:
  - Add "Display Capture" (screen)
  - Add "Audio Device" (microphone)
  - (Optional) Add "Video Device" (webcam)
```

### Step 3: Test Recording

**Before Rolling**:

```
1. Hit "Start Recording"
2. Speak clearly: "Testing, one, two, three"
3. Click around for 10 seconds
4. Stop recording
5. Play back: Are you visible? Can you hear audio? Good quality?
6. If yes, delete test file and proceed to actual recording
```

### Step 4: Record Demo

**Timing**:

- Start recording BEFORE opening browser
- Do a quick setup/introduction (30 seconds)
- Follow demo script from T4.0
- Leave a few seconds at the end for outro

**Technique**:

- Speak as if explaining to a friend (natural, conversational)
- Pause for 2-3 seconds between sections (easier to edit)
- If you mess up mid-sentence, pause 3 seconds and repeat
- Don't worry about perfection—we'll edit

**Performance**:

- Keep mouse movements smooth and deliberate
- Click visibly (so viewers see what you're doing)
- Leave items on screen long enough to read (2+ seconds each)
- Speak slightly slower than normal (viewers may not be native speakers)

### Step 5: Save & Backup

```bash
# After recording, save immediately
# Location: Desktop or dedicated folder
# Filename: byebut-demo-31aug2026.mp4

# Create backup copies
cp byebut-demo-31aug2026.mp4 ~/Dropbox/byebut-demo-backup.mp4
cp byebut-demo-31aug2026.mp4 /mnt/external-drive/byebut-demo-backup.mp4

# Verify file is playable
# Test on 2+ devices (phone, tablet, etc.)
```

---

## ✂️ Editing Guide

### Quick Edit (30 min - Minimal)

**Tool**: iMovie, Windows Photos, or DaVinci Resolve (free)

**Steps**:

1. Import video file
2. Trim intro (remove setup): Cut first 30 seconds
3. Trim outro: Cut any dead air at end
4. Remove obvious mistakes (if > 3 seconds long)
5. Export as MP4 (1920x1080, H.264)
6. Done!

### Professional Edit (2 hours - With Graphics)

**Tool**: Adobe Premiere, Final Cut Pro, or Kdenlive (free)

**Steps**:

1. Import raw recording
2. Clean audio:
   - Remove background hum (Audition)
   - Normalize levels (bring to -6dB)
   - Add noise reduction filter
3. Color grade:
   - Slight boost to saturation
   - Ensure skin tones look natural
4. Add graphics:
   - Lower third with name/title
   - Watermark (ByeBut logo)
   - Key points overlay (text on screen)
   - Call-to-action at end
5. Add captions:
   - Auto-generate (YouTube or Rev.com)
   - Manually fix errors
   - Style to match brand
6. Add background music:
   - Royalty-free music (YouTube Audio Library, Epidemic Sound)
   - Low volume (so voiceover is clear)
   - Fade in/out
7. Export:
   - Format: MP4
   - Codec: H.264
   - Bitrate: 10-15 Mbps
   - Resolution: 1920x1080
   - Frame rate: 30fps

### Advanced Edit (4+ hours - Full Production)

**Tool**: Professional editing suite (Final Cut Pro, Premiere)

**Add**:

- Motion graphics opening
- Animated transitions
- B-roll from landing page
- Product screenshots
- Customer testimonials
- Technical architecture diagrams
- Call-to-action sequences
- Multiple endings (different CTAs for different audiences)

---

## 📊 Video Specifications

### Delivery Formats

**Format A: Web Streaming** (YouTube, Vimeo, Website)

```
Codec: H.264
Resolution: 1920x1080
Frame Rate: 30fps
Bitrate: 10 Mbps
Audio: AAC, 192 kbps, 44.1 kHz
File Size: ~500-800 MB (for 10 min video)
```

**Format B: Social Media** (LinkedIn, Twitter, Facebook)

```
Codec: H.264
Resolution: 1080x1080 (Instagram), 1200x628 (LinkedIn)
Frame Rate: 30fps
Duration: ≤ 60 seconds (for social, create short version)
Bitrate: 5-8 Mbps
```

**Format C: Email/File Share** (Compressed for smaller file)

```
Codec: H.264
Resolution: 1280x720
Frame Rate: 24fps
Bitrate: 5-8 Mbps
File Size: ~200-400 MB
```

---

## 🎨 Branding Elements

### ByeBut Color Palette

```
Primary: Blue (#0066CC)
Secondary: Green (#22C55E)
Accent: Red (#EF4444)
Neutral: Gray (#6B7280)
Background: White (#FFFFFF)
Text: Dark Gray (#1F2937)
```

### Typography

```
Font: Inter or Roboto (clear, modern)
Logo: ByeBut logo (bottom right corner)
Watermark: Subtle, 15-20% opacity
```

### Graphics Elements

```
Lower Third:
  [Presenter Name]
  [Title/Role]
  [Company: ByeBut]

Key Points:
  Feature Name: [Description]
  Latency: [Measurement] (green checkmark if good)
  Security: [Level] (e.g., "Enterprise-Grade RLS")

Call-to-Action:
  "Visit families.byebut.com to get started"
  "Questions? Contact sales@byebut.com"
```

---

## 🎯 Video Purpose & Messaging

### Use Case 1: Sales Deck

**Audience**: Prospective family customers  
**Key Messages**:

- Simple, intuitive device management
- Real-time monitoring
- Privacy-first design
- Family-focused features

**CTA**: "Start your 30-day free trial"

### Use Case 2: Investor Presentation

**Audience**: Investors, stakeholders  
**Key Messages**:

- Enterprise-grade security (RLS)
- Scalable architecture (100+ devices stress tested)
- Market opportunity (families + institutions)
- Technical excellence

**CTA**: "Schedule a technical deep-dive"

### Use Case 3: Marketing/Website

**Audience**: General public (first-time visitors)  
**Key Messages**:

- What is ByeBut? (problem + solution)
- How does it work? (3-step walkthrough)
- Why is it different? (privacy, ease, features)
- What's next? (pricing, features, roadmap)

**CTA**: "See how ByeBut works" or "Learn more"

### Use Case 4: Team Documentation

**Audience**: Internal team, support, sales  
**Key Messages**:

- Complete feature walkthrough
- Common workflows
- Best practices
- Known limitations

**CTA**: N/A (internal reference)

---

## 📤 Distribution Channels

### YouTube

```
Title: "ByeBut Demo - Real-Time Device Management for Families"
Description:
  Watch how ByeBut makes family device management simple and secure.

  Demo includes:
  - Device registration (< 1 second)
  - Real-time heartbeat monitoring
  - Row Level Security (enterprise-grade privacy)
  - Multiple storage options (local/cloud/hybrid)

  Start free: https://families.byebut.com

Tags: device management, parental control, family app, security, privacy
Thumbnail: Screenshot of device online in dashboard + ByeBut logo
Playlist: "Product Demos"
```

### LinkedIn

```
Post: "Introducing ByeBut's core feature: Real-time device monitoring
with enterprise-grade security. Watch how families register a device
and monitor it instantly. #DeviceManagement #FamilyTech #Security"

Link: YouTube video
Hashtags: #ByeBut #FamilyTech #Privacy #DeviceManagement
```

### Website

```
Landing Page: /product-demo
Description: "See ByeBut in action"
Video Embed: YouTube player (iframe)
Text: Feature list + CTA buttons
```

### Email

```
Subject: "See ByeBut in Action — Live Product Demo"
Body:
  "Hi [Name],

  Want to see how ByeBut works? Here's a 10-minute walkthrough.

  [EMBEDDED VIDEO or LINK]

  Get started in < 2 minutes: [CTA BUTTON]

  Questions? Reply to this email."
```

---

## 📋 Recording Checklist

### Pre-Recording

- [ ] Room is quiet
- [ ] Lighting is good
- [ ] Microphone is working
- [ ] Recording software is open
- [ ] Demo environment is tested
- [ ] Script is visible/reviewed
- [ ] Internet is stable
- [ ] Recording destination is set
- [ ] Backup plan is ready

### During Recording

- [ ] Hit REC before starting
- [ ] Speak clearly and at moderate pace
- [ ] Follow script but be conversational
- [ ] Move mouse deliberately
- [ ] Let each screen stay for 2+ seconds
- [ ] Pause for 3 seconds between sections
- [ ] Monitor audio levels (should not peak)
- [ ] Check for mistakes but don't re-record entire video

### Post-Recording

- [ ] Save file immediately
- [ ] Create backup copies
- [ ] Test playback on multiple devices
- [ ] Verify audio/video quality
- [ ] Plan editing schedule
- [ ] Share with team for feedback

---

## 🎁 Deliverables Checklist

By end of Day 4 (31 Aug):

- [ ] **Raw Video**: byebut-demo-31aug2026.mp4 (unedited)
- [ ] **Edited Video**: byebut-demo-31aug2026-final.mp4 (polished)
- [ ] **Thumbnail**: byebut-demo-thumbnail.png (1280x720)
- [ ] **Subtitles**: byebut-demo.srt (optional, for accessibility)
- [ ] **Backup**: All files backed up to cloud storage

**Files to Share**:

```
📁 byebut-demo-2026-08-31/
├── byebut-demo-raw.mp4 (backup, unedited)
├── byebut-demo-final.mp4 (main deliverable)
├── byebut-demo-thumbnail.png
├── byebut-demo.srt (captions, if generated)
├── metadata.json (title, description, tags)
└── README.md (notes about video)
```

---

## 💡 Pro Tips for Better Video

### Audio

- ✅ Use external microphone (sounds more professional)
- ✅ Record in quiet room (minimize background noise)
- ✅ Speak slightly slower than normal (easier to follow)
- ✅ Take pauses between sentences (adds emphasis)
- ❌ Don't use laptop microphone (sounds tinny)
- ❌ Don't record near fans, AC, or open windows

### Visual

- ✅ Use high-contrast theme (darker UI shows better on video)
- ✅ Zoom in on important details (minimum 120% font size)
- ✅ Use mouse pointer tool (highlight what you're showing)
- ✅ Move smoothly and deliberately
- ❌ Don't click too fast (viewers can't follow)
- ❌ Don't have notifications popping up (disable)

### Performance

- ✅ Close all background apps before recording
- ✅ Disable Slack, email, chat notifications
- ✅ Put phone in airplane mode
- ✅ Close browser tabs you're not using
- ❌ Don't record if system is lagging
- ❌ Don't attempt live editing while recording

### Messaging

- ✅ Lead with the biggest benefit (not features)
- ✅ Use customer-friendly language (no jargon)
- ✅ Show real-world scenarios
- ✅ End with clear call-to-action
- ❌ Don't read from script word-for-word
- ❌ Don't use marketing buzzwords (feels inauthentic)

---

## 🎬 Post-Recording Editing Workflow

```
Timeline: Recording → Backup → Review → Edit → Color Grade →
          Add Graphics → Captions → Export → Review → Upload

Total time: 3-4 hours (with professional edit)
```

**Day-of Timeline**:

- 09:00-10:00: Record demo (including multiple takes)
- 10:00-10:30: Backup all files
- 10:30-12:00: Quick edit (trim, color, basic graphics)
- 12:00-13:00: Lunch
- 13:00-15:00: Final touches (captions, music, CTA)
- 15:00-16:00: Export and upload
- 16:00+: Share with team + stakeholders

---

## ✨ Success Criteria

**Video Quality**:

- [ ] Audio is clear and professional
- [ ] Video is 1920x1080, smooth (30fps)
- [ ] No major encoding artifacts
- [ ] Colors look accurate
- [ ] Playable on all devices

**Content Quality**:

- [ ] All 5 demo sections included
- [ ] Messaging is clear and concise
- [ ] Features are accurately represented
- [ ] Demo flows naturally
- [ ] Call-to-action is clear

**Branding**:

- [ ] ByeBut logo visible
- [ ] Brand colors used correctly
- [ ] Professional appearance
- [ ] Consistent with marketing materials

**Usability**:

- [ ] Video is < 10 minutes (or < 60 sec for social)
- [ ] File size < 1GB (optimized for sharing)
- [ ] Easy to share (YouTube link or file)
- [ ] Works on mobile devices

---

## 📞 Troubleshooting

### Video is Lagging/Stuttering

```
Cause: Screen recording dropping frames
Fix:
  - Close background apps
  - Lower resolution to 1280x720
  - Use hardware encoder (if available)
  - Re-record on less powerful app
```

### Audio is Distorted

```
Cause: Microphone too close or levels too high
Fix:
  - Adjust mic gain (should peak at -12dB)
  - Move microphone 6-12 inches away
  - Use microphone shock mount
  - Re-record with adjusted levels
```

### Video File Won't Export

```
Cause: Codec incompatibility or corrupted file
Fix:
  - Try different export format
  - Restart editing software
  - Re-record video
  - Use online converter (Handbrake)
```

---

**Prepared by**: Kiro AI  
**Date**: 2026-08-28  
**Status**: ✅ **RECORDING GUIDE READY**  
**Target Completion**: 31 August 2026, 5 PM UTC
