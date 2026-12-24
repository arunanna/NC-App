# Local gallery samples

These files are included only by the development-only fixture app. They never
connect to Firebase, S3 or patient APIs. PDFs contain synthetic text and an
explicit demo banner. The MP4 is a six-second silent pan/zoom of the lake photo,
encoded as H.264 with no audio stream. It demonstrates playback, not a clinical
event. Selected local files in this fixture are retained only until logout or
fixture unmount so their original bytes can be previewed and shared.

Photographs by www.Pixel.la Free Stock Photos, CC0 1.0 public-domain dedication:

- `sample-lake.jpg`: https://commons.wikimedia.org/wiki/File:Landscape-mountains-nature-lake_(24326735085).jpg
- `sample-mountains.jpg`: https://commons.wikimedia.org/wiki/File:Landscape-mountains-nature-clouds_(24326664915).jpg

The sample PDFs were created with ReportLab; first-page PNGs were rendered with
Poppler. These previews are never substitutes for a patient's actual documents.
