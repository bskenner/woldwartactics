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
        if (typeof Sprites !== 'undefined') Sprites.crisp(ctx);
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const terrain = this.terrain[y][x];
                const neighbors = terrain === 'house' ? {
                    left: x > 0 && this.terrain[y][x - 1] === 'house',
                    right: x < this.width - 1 && this.terrain[y][x + 1] === 'house',
                    top: y > 0 && this.terrain[y - 1][x] === 'house',
                    bottom: y < this.height - 1 && this.terrain[y + 1][x] === 'house'
                } : null;
                if (typeof Sprites !== 'undefined') {
                    Sprites.drawTile(ctx, terrain, x * this.tileSize, y * this.tileSize, this.tileSize, x, y, neighbors);
                } else {
                    ctx.fillStyle = '#3d7a21';
                    ctx.fillRect(x * this.tileSize, y * this.tileSize, this.tileSize, this.tileSize);
                }
            }
        }
        this.flags.forEach(flag => {
            if (typeof Sprites !== 'undefined') Sprites.drawFlag(ctx, flag, this.tileSize);
        });
    }
}


if (typeof module !== 'undefined' && module.exports) module.exports = { GameMap };
