# Credits

Everything you see and hear in Quarterlight is made by its own code while it runs: the city, the bodies, the signs, the pictures on them, every sound and every tune. No picture, model, sample or
song of somebody else is in this folder. The story, its people and places and all words were written for it. So was the code, except for the small pieces named at the end.

Quarterlight itself is under the [MIT licence](../LICENSE): everybody may use it, change it and pass it on.

It stands on a few things others have made and given away. `npm` puts them into `node_modules`, each with the full text of its licence:

| What | For | By | Licence |
| --- | --- | --- | --- |
| [three.js](https://threejs.org) | drawing in the browser | three.js authors | MIT |
| [ws](https://github.com/websockets/ws) | the line between browser and server | Einar Otto Stangvik, Arnout Kazemier, Luigi Pinca and contributors | MIT |
| [Lucide](https://lucide.dev) | the small icons | Lucide Icons and contributors; some icons come from Feather, Copyright (c) 2013-present Cole Bemis | ISC, those from Feather MIT |
| [Bungee](https://github.com/djrrb/Bungee) | the letters of the marquees | The Bungee Project Authors | SIL Open Font License 1.1 |
| [Barlow and Barlow Condensed](https://github.com/jpt/barlow) | the letters of the interface | The Barlow Project Authors | SIL Open Font License 1.1 |
| [VT323](https://github.com/phoikoi/VT323) | the letters on screens | The VT323 Project Authors | SIL Open Font License 1.1 |
| [Fontsource](https://fontsource.org) | the packages with these letters | Fontsource | see each package |
| [Playwright](https://playwright.dev) | only for tests: it plays the game with real keys | Microsoft | Apache 2.0 |

[Node.js](https://nodejs.org) runs the server and brings the database, SQLite, along.

Whoever passes this folder on leaves the licences in `node_modules` where they are, or the next `npm ci` brings them back.

## Small pieces in the code

These follow what others have published, here and in the older versions that have them.

| What | Where | By | Licence |
| --- | --- | --- | --- |
| QR codes: the marks, the format bits, the way through the squares, the masks | `modules/ops/shared/qr.js` | [QR Code generator library](https://www.nayuki.io/page/qr-code-generator-library), Copyright (c) Project Nayuki | MIT |
| Random numbers in shaders, with the number 0.1031 | every shader with that number | [Hash without Sine](https://www.shadertoy.com/view/4djSRW), Copyright (c) 2014 David Hoskins | MIT |
| How loud the ear finds a sound: `weighting` | `client/kernel/audio-bake.js` | [libebur128](https://github.com/jiixyj/libebur128), Copyright (c) 2011 Jan Kokemüller | MIT |
| Smooth edges: `EDGE` | `client/kernel/engine-post.js` | FXAA 3.11 by Timothy Lottes, Copyright (c) 2014-2015, NVIDIA CORPORATION, and its short form for the web, Copyright (c) 2011 by Armin Ronacher | BSD, three clauses |

Formulas and numbers that ask for nothing, with thanks: Ken Perlin (noise), Tommy Ettinger (mulberry32), Austin Appleby (MurmurHash3) and Yann Collet (the end of xxHash) in `shared/rng.js` and
`shared/protocol.js`; Jorge Jimenez (the fine pattern with the number 52.9829189, in which things fade); Marius Bjørge (the glow around lamps in `engine-post.js`); Paul Kellet (pink noise in
`audio-kit.js`); Kevin Karplus and Alex Strong (the plucked string in `club/client/make/sounds.js`); Steven Worley (cells in `shared/rng.js`); Gustavo Machado, Manuel Oliveira and Leandro Fernandes
(what each kind of eye sees, the tables in `shell/client/comfort/colours.js`); Martijn Steinrucken, The Art of Code (short random numbers in shaders, only in older versions).

The MIT License, for the pieces above that name it:

> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in
> all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
> THE SOFTWARE.

The BSD License with three clauses, for the smooth edges:

> Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:
>
> * Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
>
> * Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
>
> * Neither the names of the copyright holders nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.
>
> THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
