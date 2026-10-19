# Voice-over script

One line per file in `public/vo/NN.wav`; the start time of each is in `VO` in
`src/intro/Intro.tsx` (seconds into the film).

| # | At | Scene | Line |
|---|----|-------|------|
| 01 | 0.5s | 3D icon | Reviewing a prototype shouldn't take a meeting. |
| 02 | 5.3s | Wordmark lands | Meet Annot. |
| 03 | 7.2s | Roles wheel | Built for everyone who reviews the work. |
| 04 | 9.8s | Feedback on live prototypes | Feedback, on live prototypes. |
| 05 | 15.2s | Hero: select, click | Click anything on the page, and leave a note right where it belongs. |
| 06 | 22.5s | Notes panel arrives | Every note lands in one list, with a screenshot. |
| 07 | 26.0s | Phones | See every screen size at once, and catch what breaks on small screens. |
| 08 | 32.9s | Voice + summary | Speak your notes instead of typing. Your own AI key tidies them up, and sums up the review. |
| 09 | 40.4s | PDF | Then hand over the whole review in one PDF. |
| 10 | 47.0s | Coming Soon | And there's more on the way. |
| 11 | 50.1s | Sign-off | Annot. Annotate live prototypes. |

The draft voice is macOS `say -v Samantha -r 178`, converted with
`afconvert -f WAVE -d LEI16@48000 -c 2`.
