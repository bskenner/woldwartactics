class GameMap {
    constructor(width, height, tileSize) {
        this.width = width;
        this.height = height;
        this.tileSize = tileSize;
        this.terrain = this.generateTerrain();
        this.flags = this.placeFlagPoints();
    }

    generateTerrain() {
        const terrain = Array.from({ length: this.height }, () => Array(this.width).fill('ground'));
        const noise = (x, y) => {
            const value = Math.sin((x + 11) * 12.9898 + (y + 7) * 78.233) * 43758.5453;
            return value - Math.floor(value);
        };
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const woodland = ((x - 31) ** 2) / 120 + ((y - 8) ** 2) / 68 < 1 ||
                    ((x - 7) ** 2) / 80 + ((y - 22) ** 2) / 55 < 1;
                const field = x > 11 && x < 25 && y > 6 && y < 21;
                if (woodland && noise(x, y) > .2) terrain[y][x] = 'tree';
                else if (field && noise(x, y) > .25) terrain[y][x] = 'field';
                else if (noise(x, y) > .94) terrain[y][x] = 'crater';
            }
        }
        // A winding stream divides the sector and creates a meaningful route.
        for (let y = 0; y < this.height; y++) {
            const riverX = Math.round(20 + Math.sin(y * .35) * 3);
            for (let x = riverX - 1; x <= riverX + 1; x++) {
                if (x >= 0 && x < this.width) terrain[y][x] = 'river';
            }
        }
        // Roads and parallel trench lines read as continuous landmarks.
        for (let x = 3; x < this.width - 3; x++) terrain[5][x] = 'road';
        for (let x = 5; x < this.width - 4; x++) terrain[24][x] = 'road';
        for (let x = 9; x < 18; x++) terrain[8][x] = 'trench';
        for (let x = 23; x < 33; x++) terrain[20][x] = 'trench';
        [[8, 4], [29, 5], [10, 19], [34, 22], [25, 13]].forEach(([x, y]) => {
            terrain[y][x] = 'house';
            if (terrain[y][x + 1]) terrain[y][x + 1] = 'house';
        });
        return terrain;
    }

    placeFlagPoints() {
        const flags = [];
        // Place 5 flags at strategic points
        const flagPositions = [
            {x: 2, y: 2}, {x: this.width-3, y: 2},
            {x: Math.floor(this.width/2), y: Math.floor(this.height/2)},
            {x: 2, y: this.height-3}, {x: this.width-3, y: this.height-3}
        ];
        
        flagPositions.forEach(pos => {
            flags.push({
                x: pos.x,
                y: pos.y,
                owner: null
            });
        });
        return flags;
    }

    draw(ctx) {
        const terrainColors = {
            'ground': '#7c7c5d',
            'field': '#817c46',
            'tree': '#4c6749',
            'house': '#806a4e',
            'trench': '#514c42',
            'crater': '#5c5748',
            'road': '#8b805f',
            'river': '#55757a'
        };

        // Draw terrain
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const terrain = this.terrain[y][x];
                ctx.fillStyle = terrainColors[terrain];
                ctx.fillRect(
                    x * this.tileSize,
                    y * this.tileSize,
                    this.tileSize,
                    this.tileSize
                );
                const px = x * this.tileSize, py = y * this.tileSize, size = this.tileSize;
                if (terrain === 'ground' || terrain === 'field' || terrain === 'road') {
                    ctx.strokeStyle = terrain === 'field' ? 'rgba(193, 174, 91, .18)' : 'rgba(39, 50, 39, .16)';
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    for (let i = 4; i < size; i += 9) {
                        ctx.moveTo(px + i, py + 5 + ((x * 7 + y * 3 + i) % 9));
                        ctx.lineTo(px + i + 4, py + 5 + ((x * 7 + y * 3 + i) % 9));
                    }
                    ctx.stroke();
                } else if (terrain === 'tree') {
                    ctx.fillStyle = '#304936';
                    ctx.beginPath(); ctx.arc(px + size * .45, py + size * .45, size * .22, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = '#5d7650';
                    ctx.beginPath(); ctx.arc(px + size * .62, py + size * .36, size * .17, 0, Math.PI * 2); ctx.fill();
                } else if (terrain === 'house') {
                    ctx.fillStyle = '#473e33'; ctx.fillRect(px + 5, py + 8, size - 10, size - 12);
                    ctx.fillStyle = '#a1855a'; ctx.fillRect(px + 9, py + 11, size - 18, 5);
                    ctx.strokeStyle = '#2b2b25'; ctx.strokeRect(px + 5, py + 8, size - 10, size - 12);
                } else if (terrain === 'trench') {
                    ctx.strokeStyle = '#272b27'; ctx.lineWidth = 4;
                    ctx.beginPath(); ctx.moveTo(px + 3, py + size * .65); ctx.lineTo(px + size - 3, py + size * .35); ctx.stroke();
                    ctx.strokeStyle = '#807157'; ctx.lineWidth = 1; ctx.stroke();
                } else if (terrain === 'crater') {
                    ctx.fillStyle = '#403d35'; ctx.beginPath(); ctx.ellipse(px + size * .52, py + size * .53, size * .25, size * .14, -.3, 0, Math.PI * 2); ctx.fill();
                    ctx.strokeStyle = '#81755a'; ctx.stroke();
                } else if (terrain === 'river') {
                    ctx.strokeStyle = 'rgba(177, 205, 195, .22)'; ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.moveTo(px + 4, py + size * .35); ctx.quadraticCurveTo(px + size * .5, py + size * .7, px + size - 4, py + size * .4); ctx.stroke();
                }
            }
        }

        // Draw flags
        this.flags.forEach(flag => {
            const cx = flag.x * this.tileSize + this.tileSize/2, cy = flag.y * this.tileSize + this.tileSize/2;
            ctx.fillStyle = flag.owner === 'Allies' ? '#7898a7' : flag.owner === 'Germany' ? '#a9574b' : '#c4a75e';
            ctx.strokeStyle = '#211f19'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(cx, cy, this.tileSize*.32, 0, Math.PI*2); ctx.fill(); ctx.stroke();
            ctx.strokeStyle = '#e6d9ad'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy+9); ctx.lineTo(cx, cy-10); ctx.stroke();
            ctx.fillStyle = '#e6d9ad'; ctx.beginPath(); ctx.moveTo(cx,cy-10); ctx.lineTo(cx+9,cy-6); ctx.lineTo(cx,cy-2); ctx.closePath(); ctx.fill();
        });
    }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { GameMap };
