# Third-party notices

This repository is distributed as a static web application. The inventory below records third-party materials that are shipped to users by GitHub Pages.

## Stockfish.js / Stockfish

- Files:
  - `vendor/stockfish-18-lite-single.js`
  - `vendor/stockfish-18-lite-single.wasm`
- Declared upstream in file header: Stockfish.js 18, copyright 2026 Chess.com, LLC.
- Declared upstream repository: `https://github.com/nmrugg/stockfish.js`
- Based on Stockfish: `https://github.com/official-stockfish/Stockfish`
- Declared license in file header: GPLv3.
- Neural network declared in file header: `nn-9067e33176e`, by Linmiao Xu.
- Current checksums are tracked in `vendor/SHA256SUMS`.
- Verified provenance: `vendor/PROVENANCE.md` records what was independently confirmed
  (as of 2026-08-31) about these exact files — the two vendored files were downloaded
  fresh from `nmrugg/stockfish.js` release `v18.0.0` ("Stockfish 18") and are byte-for-byte
  identical to that release's published `stockfish-18-lite-single.js`/`.wasm` assets, whose
  declared upstream Stockfish commit (`cb3d4ee9b47d0c5aae855b12379378ea1439675c`, tagged
  `sf_18`) and required Emscripten version (`3.1.7`) were also confirmed to be real. That
  file also lists what is still open: no from-source rebuild was performed, and there is no
  public CI log for the exact release asset. Read it before assuming more than "verified
  official release asset" has been established.
- Standing offer of source: see the GPLv3 written offer at the end of
  `vendor/PROVENANCE.md`.

Operational requirement: when replacing these files, update `vendor/SHA256SUMS` and `vendor/PROVENANCE.md` with the exact upstream version, source commit or release, build command, and corresponding source archive used to produce the new artifacts.

## Chess piece SVGs

- Files: `assets/pieces/cburnett/*.svg`
- Set name in path: `cburnett`
- Author: Colin M.L. Burnett (Wikimedia username `Cburnett`).
- Original source: Wikimedia Commons, e.g. `https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces` and individual files such as `https://commons.wikimedia.org/wiki/File:Chess_klt45.svg` (uploaded 2006-12-27). This is the same widely-used "cburnett" set that lichess.org ships as one of its board piece sets (`https://github.com/lichess-org/lila/tree/master/public/piece/cburnett`); lichess's own `COPYING.md` attributes that set to Colin M.L. Burnett as well (`https://github.com/lichess-org/lila/blob/master/COPYING.md`).
- License: multi-licensed by the original author under any of the following, redistributor's choice — GNU Free Documentation License 1.2 or later, Creative Commons Attribution-ShareAlike 3.0 Unported (CC BY-SA 3.0), 3-clause BSD License, or GNU General Public License v2 or later (GPLv2+). (Lichess elects the GPLv2+ option in its own COPYING.md.)
- Required attribution: if redistributed under the CC BY-SA 3.0 or GFDL options, credit is required — e.g. "Chess piece set by Colin M.L. Burnett, CC BY-SA 3.0" with a link to the license. The GPLv2+ and BSD options carry their own standard notice/source-availability terms instead of a CC-style credit line.
- Confidence: high — corroborated independently by the Wikimedia Commons file pages and by lichess.org's own published license file, both of which agree on the author and on GPLv2+ being one of the valid license choices. The local files here are unmodified plain SVGs with the same 45x45 viewBox convention as the canonical set; they carry no embedded metadata of their own, so this confirms the set identity but not a byte-for-byte checksum match.

- **Licence elected for this project (recorded 2026-09-30): the GNU General Public License, version 2 or (at our option) any later version (GPLv2+), used here under GPL version 3 or later (GPL-3.0-or-later).** That is the licence of this project (`LICENSE`) and of its Stockfish component, and the "or later" clause of the GPLv2+ option is what allows it. The other options (GFDL, CC BY-SA 3.0, BSD) are not relied on, so no CC-style credit line is *required* for them; the credit below is given anyway.
- Notices reproduced (GPL: copyright notice, no-warranty notice, pointer to the licence): `assets/pieces/cburnett/NOTICE.txt` ships next to the SVGs (the `assets/` directory is deployed as a whole, so it is published with them), and the licence text is `LICENSE` at the root of the site and of the repository.
- Credit shown in the app (Profiles and data > About, the landing footer): "Chess pieces: Colin M.L. Burnett (Cburnett), GPL v2 or later, via Wikimedia Commons".
- The files here are the unmodified SVGs, so they are their own corresponding source. Checksums of the twelve files are not tracked: the set is identified by author, path and the canonical 45x45 viewBox (see "Confidence" above).

Operational requirement: keep these files in the third-party inventory, keep `NOTICE.txt` next to them, and record here any change of licence election.

## Landing artwork

- File shipped: `assets/landing/board.svg`, a chess diagram drawn by `scripts/build-landing-board.js` (this project, GPL-3.0-or-later).
- It contains the Cburnett pieces described above (GPLv2+ option, same credit and notice). The position is from Morphy's "Opera Game" (Paris, 1858).

If the artwork is ever replaced, record the new origin here before shipping it.

## Fonts (self-hosted)

The interface fonts are served from this site (`assets/fonts/`); no request goes to Google Fonts or any other font provider, so visiting the site discloses nothing to a third party through fonts. The family is a variable font in WOFF2 format, restricted to the Latin and Latin Extended subsets (both files are precached by the service worker so the typography is the same offline; the browser only fetches a "latin-ext" file when a glyph outside the Latin range appears). The files are the unmodified WOFF2 subsets distributed by the Fontsource project (`@fontsource-variable/inter` 5.3.0 and `@fontsource-variable/cormorant` 5.3.0 from the npm registry), which repackages the upstream releases.

### Inter

- Files: `assets/fonts/inter-latin-wght.woff2`, `assets/fonts/inter-latin-ext-wght.woff2` (about 48 KB and 85 KB).
- Use: the interface and body text (`--font-ui`, family name "Ludus Sans" in `css/system.css`).
- Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter).
- License: SIL Open Font License, Version 1.1 (https://openfontlicense.org). The Font Software may be used, studied, copied, merged, embedded, modified, redistributed and sold, provided the copyright notice and licence travel with it and that modified versions do not use the Reserved Font Name. The full licence text ships next to the font files as `assets/fonts/OFL-Inter.txt`.

Operational requirement: if the fonts are ever replaced or loaded from a remote provider, update this section first (provider, privacy impact, licence) and the `font-src` directive of the Content-Security-Policy in `index.html`.

## Brand mark and icons

- Files: `assets/brand/logo.svg`, `assets/brand/favicon.svg`, `assets/icons/icon-192.png`, `assets/icons/icon-512.png`, `assets/icons/icon-maskable-512.png`, `assets/icons/apple-touch-icon.png`.
- Origin: an original mark drawn for this project (a crowned, masked pawn, built from plain geometric paths); the PNG icons are rendered from the SVG with Chromium. No third-party artwork or font is embedded in these files (the SVGs contain no text).
- License: same as the project (GPL-3.0-or-later).

## Opening names (Lichess chess-openings dataset)

- Files shipped: `js/data/openings.data.js` (generated, about 275 KB), built by `scripts/build-openings.js` from `data/openings/{a,b,c,d,e}.tsv` (the dataset as published, 3,865 named lines, not deployed).
- Source: `https://github.com/lichess-org/chess-openings` (ECO code, name and moves of each line), downloaded 2026-11-02.
- License: public domain (CC0). The dataset's README says: "As a collection of facts, this data set is in the public domain". No attribution is required; it is credited here anyway.
- What the app does with it: names the opening of each downloaded game by the deepest dataset position it reached (positions are matched by board, side to move, castling and en passant, so move orders that transpose find the same name), finds where the game left the book, and lists the book moves from a position in the coach. In English the names are shown as published; in Spanish the app shows its own translation of the known ones (`data/openings/es.json`) and the published English name for the rest.

## Capacitor (iPhone app only)

- Not part of the website: Xcode downloads it (Swift package `capacitor-swift-pm`, version pinned in `ios/App/CapApp-SPM/Package.swift`) and links it into the iPhone app.
- Upstream repository: `https://github.com/ionic-team/capacitor`
- License: MIT, copyright Drifty Co. (text below). Capacitor also links Apache Cordova code (`Cordova.framework`), under the
  Apache License 2.0 (notice and text below).
- The iPhone app carries this file, so both licences travel with it. Texts copied on 2026-12-25: the MIT one from `LICENSE.md`
  of the Swift package, version 8.7.2; the Cordova notice from `NOTICE` in `https://github.com/apache/cordova-ios`; the Apache
  one from `https://www.apache.org/licenses/LICENSE-2.0.txt`.

Operational requirement: when the pinned version changes, compare these texts with the new package's.

### Capacitor: MIT License

```text
The MIT License (MIT)

Copyright (c) 2022-present Drifty Co.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Third-party components, software, and/or libraries (collectively, "components") are included under the licenses specified by their authors. For information about these third-party licenses, refer to the separate legal notices governing such components at NOTICE file at the top level of the package.
```

### Apache Cordova: NOTICE

```text
Apache Cordova
Copyright 2012 The Apache Software Foundation

This product includes software developed at
The Apache Software Foundation (http://www.apache.org/).
```

### Apache Cordova: Apache License 2.0

```text
                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
```
