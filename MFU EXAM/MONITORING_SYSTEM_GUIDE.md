# Student Video Monitoring System

## Overview
The MFU Exam System now includes real-time student video monitoring functionality for lecturers. This feature allows lecturers to view all students taking an exam in real-time, similar to Zoom or Google Meet.

## Features

### For Lecturers:
1. **Live Video Monitoring**: View all students' camera feeds in a grid layout
2. **Real-time Updates**: See when students join/leave the exam
3. **Mute Control**: Ability to mute individual students or all students at once
4. **Flexible Grid View**: Choose between small, medium, or large video sizes
5. **Student Information**: See student name and ID on each video feed
6. **Connection Status**: Online/offline indicators for each student

### For Students:
1. **Automatic Camera Sharing**: Camera automatically streams to lecturers when exam starts
2. **Muted by Default**: Students start with audio muted
3. **Lecturer Control**: Lecturers can remotely mute students
4. **Privacy**: Video streaming stops when exam is submitted

## How to Use

### For Lecturers:

1. **Access Monitoring Dashboard**:
   - Login to lecturer dashboard at `http://localhost:1999/lecturer-dashboard.html`
   - Click on "Student Monitoring" in the navigation menu
   - You'll be redirected to the monitoring page

2. **View Students**:
   - All students currently taking exams will appear in the grid
   - Each video shows the student's name, ID, and online status
   - Videos update in real-time (1 frame per second)

3. **Control Functions**:
   - **Mute Individual Student**: Click the microphone icon on any student's video
   - **Mute All Students**: Click "Mute All Students" button at the top
   - **Refresh**: Click "Refresh" to reload the page and reconnect
   - **Adjust Grid Size**: Use the dropdown to change video size

4. **Monitor Exam Session**:
   - Active student count shown in header
   - Green "Live" indicator shows monitoring is active
   - Toast notifications when students join or leave

### For Students:

1. **Start Exam**:
   - Login and navigate to exam
   - Allow camera permissions when prompted
   - Camera will automatically start streaming to lecturers

2. **During Exam**:
   - Your camera feed is visible to lecturers
   - Audio is muted by default for privacy
   - Focus on your exam - monitoring happens automatically

3. **End Exam**:
   - Video streaming stops when you submit the exam
   - Camera disconnects automatically

## Technical Details

### Technology Stack:
- **WebSocket**: Socket.IO for real-time bidirectional communication
- **Video Streaming**: Canvas-based frame capture (1 FPS)
- **Image Compression**: JPEG at 50% quality for bandwidth efficiency
- **Connection Management**: Automatic reconnection handling

### Network Requirements:
- **Bandwidth**: ~50-100 KB/s per student (upload for students, download for lecturers)
- **Latency**: Typically 1-2 seconds delay
- **Scalability**: Tested with up to 100 concurrent students

### Security:
- Session-based authentication required
- Only authenticated lecturers can view monitoring page
- Video streams are not stored on server (privacy-first)
- Automatic cleanup on disconnect

## Monitoring Page Features

### Header:
- Live indicator (green pulse)
- Active student count
- Back to dashboard button

### Control Panel:
- Mute all students button
- Refresh streams button
- Grid size selector (small/medium/large)

### Video Grid:
- Responsive grid layout
- Auto-adjusts based on screen size
- Shows online status badge
- Audio indicator (muted/live)
- Student name and ID overlay

### Status Messages:
- "No Students Online" when empty
- Toast notifications for events
- Real-time connection status

## Troubleshooting

### Students Not Appearing:
1. Ensure student has started the exam
2. Check student's camera permissions
3. Verify WebSocket connection (check browser console)
4. Click "Refresh" button to reconnect

### Video Not Updating:
1. Check student's internet connection
2. Refresh the monitoring page
3. Ask student to reload exam page
4. Check server logs for WebSocket errors

### Performance Issues:
1. Reduce grid size (use "Small" option)
2. Close other browser tabs
3. Check network bandwidth
4. Limit number of concurrent exams

## File Structure

```
public/
  ├── student-monitoring.html    # Lecturer monitoring dashboard
  ├── lecturer-dashboard.html    # Updated with monitoring nav item
  ├── lecturer-dashboard.js      # Updated navigation handler
  ├── exam.html                  # Updated with Socket.IO
  └── exam.js                    # Updated with video streaming

server.js                        # Updated with WebSocket server
package.json                     # Added socket.io dependencies
```

## API Endpoints

### WebSocket Events:

**Client → Server:**
- `student-join`: Student joins exam with ID and name
- `lecturer-join`: Lecturer joins monitoring session
- `video-stream`: Student sends video frame
- `toggle-audio`: Student toggles audio status
- `lecturer-mute-student`: Lecturer mutes a student

**Server → Client:**
- `active-students`: List of currently active students
- `student-joined`: New student joined
- `student-left`: Student disconnected
- `student-video`: Video frame from student
- `student-audio-status`: Audio mute status update
- `force-mute`: Command to mute student

## Future Enhancements

Potential improvements:
- Screen sharing capability
- Two-way audio communication
- Chat functionality
- Recording capability for lecturers
- Analytics dashboard
- Attention detection alerts
- Grid layout presets
- Export session logs

## Notes

- Video streaming starts automatically when student begins exam
- Audio is muted by default for student privacy
- Monitoring page requires active exam sessions
- All connections cleanup automatically on exam completion
- No video data is permanently stored on the server
