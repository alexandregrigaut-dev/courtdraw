# From the texts of a sport to its plays

Not for main: helpers for the two chats that build the 95 plays. `<tree>` is your checkout of the site.

1. Read the tab of the document with the docs connector (engine "prose") and save the whole answer in a file, as it is.
2. `python3 tools/try.py <tab file>` compares every play with the finished line at the end of the tab. All must say True.
3. Write a small settings file, see `example-5-a-side.json`: id, slug, `show` (x1, x2, y1, y2 for the phone), `beside` (where the ball lies), `key` (new "Who is who"), `swap` (words or points to change; it stops if a text is not found).
4. `python3 tools/addplays.py <tree> <tab file> <settings>` writes library-plays.txt and play-pages-data.js. Run it again as often as you like: it replaces.
5. In `<tree>`: build-library.mjs, sync-plays.mjs, play-pages.mjs --pictures, sync-plays.mjs, then tests/library-plays.mjs and tests/plays.mjs. `ENGINES=none node tests/plays.mjs` and `node tests/plays.mjs "nobody covers"` find nearly everything in 20 seconds.
6. `node tools/beside.mjs <tree> <id>…` finds the places of the ball where it touches no opponent. It also shows who is in the way.
7. `node tools/sheet.mjs <tree> <sport page> out.png` draws all plays of a sport for Jarvis. `node tools/phone.mjs <tree> out.png /plays/<sport>/<play>/…` shows pages on a phone.

What nearly every text needs:
- No "upper", "lower", "left" or "right" for a place in the picture: on a phone the court stands upright.
- Who does not move must be in the key, and that sentence ends with "stand still here."
- "The other players are not shown." may stand on one page only: say it in another way each time.
- Both goalkeepers are GK. Labels of three letters are too small on a phone.
- A label under 10.5 px means: the view is too wide, or two players come closer than 48 units.
