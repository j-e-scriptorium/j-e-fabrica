# Five Amorous Videos: the films

The essay page (`../index.html`) plays these five files, by these exact names:

| File | Poem |
|---|---|
| `la-belle-dame-sans-merci.mp4` | Keats, "La Belle Dame sans Merci" |
| `the-song-of-wandering-aengus.mp4` | Yeats, "The Song of Wandering Aengus" |
| `fata-morgana.mp4` | Christina Rossetti, "Fata Morgana" |
| `the-photograph.mp4` | Hardy, "The Photograph" |
| `two-poems-by-herrick.mp4` | Herrick, two poems from *Hesperides* |

Each should be an MP4 with H.264 video and AAC audio, the encoding every browser plays, with its index at the front of the file so playback can start before the download finishes. GitHub refuses any file over 100 MB, and its upload-by-browser page refuses any over 25 MB; larger files have to be pushed with git from the command line.

To re-encode a film to fit (lower `-crf` is larger and sharper, higher is smaller; 23–28 is the useful range):

```bash
ffmpeg -i original.mp4 -c:v libx264 -preset slow -crf 24 -vf "scale=-2:'min(1080,ih)'" -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart la-belle-dame-sans-merci.mp4
```
