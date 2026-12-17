# Stockfish 19 im Browser

Diese Dateien sind unverändert aus dem npm-Paket [`stockfish`](https://www.npmjs.com/package/stockfish) in Version 19.0.2 übernommen (Stockfish.js von Nathan Rugg, auf Grundlage von [Stockfish](https://github.com/official-stockfish/Stockfish)). Zugkraft nutzt die Variante „lite single-threaded“. Sie läuft in jedem aktuellen Browser ohne besondere Server-Einstellungen.

| Datei | SHA-256 |
|---|---|
| `stockfish-19-lite-single.js` | `2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c` |
| `stockfish-19-lite-single.wasm` | `ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de` |

## Lizenz

Die Engine steht unter der GNU General Public License Version 3, siehe `COPYING.txt`. Den vollständigen Quelltext gibt es hier:

- Stockfish.js 19.0.2: https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2
- Stockfish: https://github.com/official-stockfish/Stockfish

Der übrige Code von Zugkraft ruft die Engine nur als eigenständiges Programm in einem Web Worker auf und spricht mit ihr über das UCI-Protokoll.
