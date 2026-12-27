import type PhaserTypes from 'phaser';
import type { Direction, GameSession, MapDefinition, MapObject, SpeciesId, TileKind } from '../types';
import { CREATURES, MESOMON_ASSETS, PEOPLE, SCENERY, TILES, personArt, propArt } from '../assets';
import { mountBattleBackdrop, paintBattleAmbience } from './battleStage';
import { BATTLE_SHADOW_FOOT, prepareBattleShadows, shadowFrame } from './battleShadows';
import { BATTLE_CELL, BATTLE_LANDING, BATTLE_POSES, BATTLE_RENDER_SCALE, FIELD_SCREEN, battleFrame, battleOpacity, battlePose, fighterMotion } from './battleMotion';
import { impactDefense, paintBattleEffect } from './battleEffects';
import { getBattleBeat, getBattleHitSide } from '../battlePlayback';
import { paintInterior, paintInteriorFloor } from './interiors';
import { paintMileOne } from './inland';
import { paintTerrainDepth } from './terrain';
import { paintFieldLighting } from './fieldLighting';
import { paintTidalWater } from './tidalWater';
import { paintChamberInstrument } from './chamberInstrument';
import { paintExteriors } from './exteriors';
import { paintQuaySquare } from './quaySquare';
import { paintTideworks, type TideworksState } from './tideworks';
import { paintEnvironmentMotion } from './environmentMotion';
import { companionStep, creatureIdleCel, fieldFoot, humanFrame, paintCastShadow, paintFootfall, paintSensePulse, strideLift, type FieldStep } from './fieldStride';
import { foregroundForMap, paintForeground } from './foreground';
import { INTERACTION_ART, interactionArtKey, paintInteractionArt } from './interactionsArt';
import { WALK_STEP_MS } from '../input';
import { canWalk, DELTAS, getMap, getPhase, getVisibleObjects, nearbyInteractions } from '../engine';

// Native pixels relative to the interaction tile. Raised desks and recessed doors
// can be tapped on their visible faces, even where they project into the next tile.
const paintedHits: Record<string, [number, number, number, number]> = {
  'road-wheel': [-30, -42, 46, 58], 'road-basket': [0, 0, 16, 16],
  'road-stone': [0, -3, 16, 19], 'road-rail': [0, -2, 16, 18], 'road-bell': [0, -5, 16, 21],
  chart: [-5, -10, 27, 27], 'field-map': [-2, -9, 21, 25], 'satchel-hook': [-2, -19, 21, 35],
  'workshop-note': [-2, -11, 22, 27], kettle: [-2, -13, 19, 29], 'rest-rope': [-2, -4, 20, 20],
  'workshop-exit': [-2, 0, 21, 24], gangplank: [-4, 0, 24, 40],
  'workshop-door': [-7, -39, 30, 55], 'tide-door': [0, 0, 16, 16],
  'passage-door': [0, -12, 38, 33], 'chamber-door': [-9, -26, 33, 42],
};
interface TilePoint { x: number; y: number }

export interface MesomonViewOptions {
  onInteract?: (id: string) => void;
  onTap?: (tile: TilePoint, objectId?: string) => void;
  walkDestination?: () => TilePoint | undefined;
  onFirstFrame?: () => void;
  onError?: (message: string) => void;
  signal?: AbortSignal;
  /** Opt in only when sealAccuracy() also drives the caller’s input. */
  sealRing?: boolean;
}
export interface MesomonView {
  update(session: GameSession): void;
  pause(paused: boolean): void;
  sealAccuracy(): number;
  destroy(): void;
}
function faceNeighbor(x: number, y: number, fallback: Direction): Direction {
  if (Math.abs(x) + Math.abs(y) !== 1) return fallback;
  return x ? x > 0 ? 'right' : 'left' : y > 0 ? 'down' : 'up';
}
const CREATURE_DIRECTION: Record<Direction, number> = { down: 0, left: 2, right: 4, up: 6 };
const TILE: Record<TileKind, string> = { water: 'water', stone: 'stone', wood: 'dock', wall: 'wall', roof: 'roof', reeds: 'reeds', sand: 'sand', floor: 'floor', 'dark-water': 'water2', stairs: 'stair', grass: 'grass' };

const sheets = [
  { key: 'ms:tiles', url: MESOMON_ASSETS.tiles, size: 16, columns: TILES.length, rows: 1 },
  { key: 'ms:people', url: MESOMON_ASSETS.people, size: 16, columns: 15, rows: PEOPLE.length },
  { key: 'ms:creatures', url: MESOMON_ASSETS.creatures, size: 16, columns: 8, rows: CREATURES.length },
  { key: 'ms:battle', url: MESOMON_ASSETS.battle, size: BATTLE_CELL, columns: BATTLE_POSES.length, rows: CREATURES.length },
];
const artwork = [
  ...sheets.map(sheet => ({ url: sheet.url, width: sheet.columns * sheet.size, height: sheet.rows * sheet.size })),
  { url: MESOMON_ASSETS.scenery, width: 128, height: 64 },
];
const artError = 'The harbor artwork could not load. Retry when your connection returns.';
const closed = () => new DOMException('Mesomon view was closed.', 'AbortError');

async function loadArtwork(signal?: AbortSignal) {
  if (signal?.aborted) throw closed();
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, 18000);
  try {
    return await Promise.all(artwork.map(sheet => new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      const cleanup = () => {
        image.onload = null;
        image.onerror = null;
        controller.signal.removeEventListener('abort', cancel);
      };
      const cancel = () => {
        cleanup();
        image.removeAttribute('src');
        reject(signal?.aborted ? closed() : new Error(artError));
      };
      controller.signal.addEventListener('abort', cancel, { once: true });
      image.onerror = () => { cleanup(); reject(new Error(artError)); };
      image.onload = async () => {
        try {
          await image.decode();
          if (image.naturalWidth !== sheet.width || image.naturalHeight !== sheet.height) {
            throw new Error(artError);
          }
          resolve(image);
        } catch {
          reject(new Error(artError));
        } finally {
          cleanup();
        }
      };
      image.src = sheet.url;
    })));
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
    controller.abort();
  }
}

/** Phaser is imported only after the lazy Mesomon route mounts. Rules stay in engine.ts. */
export async function createMesomonView(parent: HTMLElement, options: MesomonViewOptions = {}): Promise<MesomonView> {
  const Phaser = (await import('phaser')).default;
  const images = await loadArtwork(options.signal);
  if (options.signal?.aborted) throw closed();
  let latest: GameSession | null = null;
  let currentScene: PortMarcheScene | null = null;
  let disposed = false;
  let paused = false;
  let awaitingFirstFrame = true;
  let bootTimer: ReturnType<typeof setTimeout> | null = null;
  const sealPhase = (time: number) => (time % 1800) / 1800;
  class PortMarcheScene extends Phaser.Scene {
    private ready = false;
    private mapId = '';
    private mapState = false;
    private nearbyTarget: string | undefined;
    private mapTexture: string | null = null;
    private background: PhaserTypes.GameObjects.Image | null = null;
    private fieldLight: PhaserTypes.GameObjects.Image | null = null;
    private foreground: PhaserTypes.GameObjects.Image[] = [];
    private tavian: PhaserTypes.GameObjects.Sprite | null = null;
    private companion: PhaserTypes.GameObjects.Sprite | null = null;
    private objects: { data: MapObject; sprite: PhaserTypes.GameObjects.Sprite; shadow: PhaserTypes.GameObjects.Ellipse | null }[] = [];
    private objectSignature = '';
    private decorations: PhaserTypes.GameObjects.Graphics | null = null;
    private effects: PhaserTypes.GameObjects.Graphics | null = null;
    private battleSprites: PhaserTypes.GameObjects.Sprite[] = [];
    private battleShadows: PhaserTypes.GameObjects.Image[] = [];
    private battleMode = false;
    private battleBeatKey = '';
    private beatElapsedMs = 0;
    private hitSide: 'ally' | 'enemy' | null = null;
    private battleStage: PhaserTypes.GameObjects.Graphics | null = null;
    private battleClockMs = 0;
    private fieldClockMs = 0;
    private lastSense?: number;
    private senseStart = -Infinity;
    private approachKey = '';
    private approachElapsed = 0;
    private moveStart = 0;
    private fieldStep?: FieldStep;
    private from = { x: 0, y: 0 };
    private target = { x: 0, y: 0 };
    private companionFacing: Direction = 'down';
    private talkFacing?: Direction;
    private playerShadow: PhaserTypes.GameObjects.Ellipse | null = null;
    private companionShadow: PhaserTypes.GameObjects.Ellipse | null = null;
    private previousPosition = '';
    private companionFrom = { x: 0, y: 0 };
    private companionTarget = { x: 0, y: 0 };
    constructor() { super({ key: 'PortMarche' }); }
    create(): void {
      if (disposed) return;
      if (bootTimer) clearTimeout(bootTimer);
      bootTimer = null;
      for (const [i, sheet] of sheets.entries()) {
        const texture = this.textures.addSpriteSheet(sheet.key, images[i], { frameWidth: sheet.size, frameHeight: sheet.size });
        if (!texture || texture.getFrameNames().length !== sheet.columns * sheet.rows) {
          options.onError?.(artError);
          return;
        }
      }
      const scenery = this.textures.addImage('ms:scenery', images[sheets.length]);
      if (!scenery) { options.onError?.(artError); return; }
      this.textures.createCanvas('ms:touch-tile', 16, 16);
      for (const key of INTERACTION_ART.keys) {
        const texture = this.textures.createCanvas(`ms:interaction:${key}`, INTERACTION_ART.width, INTERACTION_ART.height);
        if (!texture) continue;
        paintInteractionArt(texture.context, key);
        texture.refresh();
      }
      for (const [name, frame] of Object.entries(SCENERY)) {
        scenery.add(name, 0, frame.x, frame.y, frame.width, frame.height);
      }
      this.ready = true; registerScene(this);
      this.cameras.main.setRoundPixels(true);
      this.decorations = this.add.graphics().setDepth(-20);
      this.effects = this.add.graphics().setDepth(10000);
      this.playerShadow = this.add.ellipse(0, 0, 10, 3, 0x102224, 0.3);
      this.companionShadow = this.add.ellipse(0, 0, 9, 3, 0x102224, 0.3).setVisible(false);
      this.tavian = this.add.sprite(0, 0, 'ms:people', 0).setOrigin(0.5, 1);
      this.companion = this.add.sprite(0, 0, 'ms:creatures', 0).setOrigin(0.5, 1).setVisible(false);
      this.game.canvas.setAttribute('aria-hidden', 'true');
      this.game.canvas.dataset.scene = 'field';
      this.game.canvas.style.imageRendering = 'pixelated';
      this.game.canvas.style.touchAction = 'none';
      this.scale.updateBounds();
      this.input.on('pointerup', (pointer: PhaserTypes.Input.Pointer, over: PhaserTypes.GameObjects.GameObject[]) => {
        if (paused || disposed || !latest || getPhase(latest) !== 'explore' || pointer.getDistance() > 8 || pointer.button > 0) return;
        const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        const hit = over.find(object => object.getData('interactionId'));
        const id: string | undefined = hit?.getData('interactionId');
        if (options.onTap) options.onTap({ x: Math.floor(world.x / 16), y: Math.floor(world.y / 16) }, id);
        else if (id) options.onInteract?.(id);
      });
      if (latest) this.apply(latest);
      if (paused) this.scene.pause();
    }
    apply(session: GameSession): void {
      if (!this.ready || disposed) return;
      const map = getMap(session.save);
      const tide: TideworksState = { gateOpen: session.save.questFlags.gate_opened === true, sluiceOpen: session.save.questFlags.sluice_open === true, sealed: session.save.rifts['port-marche'] === 'sealed' };
      const pageFound = session.save.questFlags.page_found === true;
      const roadOpen = session.save.questFlags.road_wheel_open === true;
      const mapState = (map.id === 'inland' && roadOpen) || ((map.id === 'workshop' || map.id === 'harbor') && pageFound) || (map.id === 'tide-stairs' && tide.gateOpen) || (map.id === 'passage' && tide.sluiceOpen) || (map.id === 'chamber' && tide.sealed);
      if (this.mapId !== map.id || this.mapState !== mapState) {
        this.mapState = mapState;
        this.rebuildMap(map, tide, pageFound, roadOpen);
      }
      this.nearbyTarget = getPhase(session) === 'explore' ? nearbyInteractions(session.save)[0]?.id : undefined;
      if (awaitingFirstFrame) {
        awaitingFirstFrame = false;
        this.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
          if (!disposed) options.onFirstFrame?.();
        });
      }
      const visible = getVisibleObjects(session.save);
      const signature = visible.map(o => `${o.id}:${o.sprite}:${o.x}:${o.y}:${o.direction ?? ''}`).join('|') + `:${tide.gateOpen}:${tide.sluiceOpen}:${tide.sealed}`;
      if (signature !== this.objectSignature) { this.rebuildObjects(visible, tide); this.objectSignature = signature; }
      const { player } = session.save;
      const sense = Number(session.save.questFlags.sense_pulse ?? 0);
      if (this.lastSense !== undefined && sense > this.lastSense) this.senseStart = this.fieldClockMs;
      this.lastSense = sense;
      const speaker = session.dialogue && !session.dialogue.approach && visible.find(o =>
        o.kind === 'npc' && Math.abs(o.x - player.x) + Math.abs(o.y - player.y) === 1 &&
        (o.id === session.dialogue?.id || session.dialogue?.lines.some(l => l.speaker === o.label.split(' · ')[0])));
      this.talkFacing = speaker ? faceNeighbor(speaker.x - player.x, speaker.y - player.y, player.facing) : undefined;
      const nextPosition = `${player.mapId}:${player.x}:${player.y}`;
      const next = { x: player.x * 16 + 8, y: player.y * 16 + 16 };
      if (nextPosition !== this.previousPosition) {
        const jump = !this.previousPosition || Math.abs(next.x - this.target.x) + Math.abs(next.y - this.target.y) !== 16;
        if (jump) this.fieldStep = undefined;
        else {
          const x = (this.target.x - 8) / 16, y = this.target.y / 16 - 1;
          const direction = next.x > this.target.x ? 'right' : next.x < this.target.x ? 'left' : next.y > this.target.y ? 'down' : 'up';
          this.fieldStep = { x, y, surface: map.tiles[y][x], direction };
        }
        this.from = jump ? next : this.target;
        const previousFollower = this.companionTarget;
        if (jump) {
          const step = DELTAS[player.facing];
          const behind = { x: -step.x, y: -step.y };
          const offset = [behind, ...Object.values(DELTAS)].find(d =>
            canWalk(session.save, player.x + d.x, player.y + d.y, visible));
          this.companionTarget = { x: next.x + (offset?.x ?? 0) * 16, y: next.y + (offset?.y ?? 0) * 16 };
        } else this.companionTarget = this.target;
        this.companionFrom = jump ? this.companionTarget : previousFollower;
        const dx = jump ? next.x - this.companionTarget.x : this.companionTarget.x - previousFollower.x;
        const dy = jump ? next.y - this.companionTarget.y : this.companionTarget.y - previousFollower.y;
        if (dx !== 0) this.companionFacing = dx > 0 ? 'right' : 'left';
        else if (dy !== 0) this.companionFacing = dy > 0 ? 'down' : 'up';
        this.target = next; this.moveStart = this.fieldClockMs; this.previousPosition = nextPosition;
        if (jump) this.tavian?.setPosition(next.x, next.y);
      }
      this.tavian?.setVisible(!session.save.battle);
      this.companion?.setVisible(!session.save.battle && session.save.party.length > 0 && session.save.questFlags.companion_released === true);
      const hasBattle = Boolean(session.save.battle);
      if (hasBattle !== this.battleMode) { this.battleMode = hasBattle; this.setupBattle(session); }
      if (hasBattle) this.updateBattle(session);
    }
    private rebuildMap(map: MapDefinition, tide: TideworksState, pageFound: boolean, roadOpen: boolean): void {
      const entering = this.mapId !== map.id;
      this.background?.destroy(); this.background = null;
      if (this.mapTexture) this.textures.remove(this.mapTexture);
      if (this.fieldLight) {
        const key = this.fieldLight.texture.key;
        this.fieldLight.destroy();
        this.textures.remove(key);
        this.fieldLight = null;
      }
      this.mapId = map.id; this.objectSignature = '';
      this.mapTexture = `ms:map:${map.id}`;
      const texture = this.textures.createCanvas(this.mapTexture, map.width * 16, map.height * 16);
      if (texture) {
        const context = texture.context;
        if (map.id === 'inland') {
          paintMileOne(context, map, roadOpen);
        } else {
          const atlas = this.textures.get('ms:tiles').getSourceImage() as CanvasImageSource;
          context.imageSmoothingEnabled = false;
          for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
            const kind = map.tiles[y][x];
            if (kind === 'water' || kind === 'dark-water') continue;
            let tile = TILE[kind];
            if (map.ambience === 'underwharf' && kind === 'wall') tile = 'rock';
            if (map.ambience === 'underwharf' && kind === 'floor') tile = 'stone';
            if (map.id === 'ship') {
              if (kind === 'wall') tile = x === 3 ? 'port' : x === 12 ? 'starboard' : 'bow';
              if (kind === 'roof') tile = `cabin-${x - (x < 9 ? 4 : 9)}-${y - 3}`;
            }
            context.drawImage(atlas, Math.max(0, TILES.indexOf(tile as typeof TILES[number])) * 16, 0, 16, 16, x * 16, y * 16, 16, 16);
            // Wall footings, window rhythm and reeds are painted into the cached layer.
            if (kind === 'wall' && map.id !== 'ship' && map.ambience !== 'underwharf' && (x + y) % 4 === 0) context.drawImage(atlas, TILES.indexOf('window') * 16, 0, 16, 16, x * 16, y * 16, 16, 16);
            if (kind === 'stone' && (x * 7 + y * 13) % 29 === 0) { context.fillStyle = '#657D55'; context.fillRect(x * 16 + 2, y * 16 + 12, 3, 1); }
            if (kind === 'wood' && (x * 3 + y) % 17 === 0 && map.tiles[y + 1]?.[x] === 'water') context.drawImage(atlas, TILES.indexOf('rope') * 16, 0, 16, 16, x * 16, y * 16, 16, 16);
          }
          if (map.id === 'workshop') {
            for (const [x, y] of [[3, 3], [4, 3], [11, 3], [12, 3]]) context.drawImage(atlas, TILES.indexOf('shelf') * 16, 0, 16, 16, x * 16, y * 16, 16, 16);
          }
          paintTidalWater(context, map);
          paintInteriorFloor(context, map);
          paintTerrainDepth(context, map);
          paintInterior(context, map.id, { pageFound, sluiceOpen: tide.sluiceOpen });
          paintExteriors(context, map, pageFound);
          paintQuaySquare(context, map);
          paintTideworks(context, map, tide);
          if (map.id === 'chamber') paintChamberInstrument(context, tide.sealed);
          if (map.id === 'harbor') {
            const skiff = SCENERY.skiff;
            // Moored in the water directly alongside the west edge of the arrival pier.
            context.drawImage(images[sheets.length], skiff.x, skiff.y, skiff.width, skiff.height, 21 * 16, 31 * 16, skiff.width, skiff.height);
          }
        }
        // The same map data remains the collision source; these marks never add invisible blockers.
        this.background = this.add.image(0, 0, this.mapTexture).setOrigin(0).setDepth(-100);
      }
      const lightKey = `ms:lighting:${map.id}`;
      const light = this.textures.createCanvas(lightKey, map.width * 16, map.height * 16);
      if (light) {
        paintFieldLighting(light.context, map, pageFound, tide.sealed);
        // Bake most of the light into the ground once per room. Only a
        // little spills onto moving actors, so a face stays legible even
        // next to the amber window or in the violet light of the rift.
        if (texture) {
          const ctx = texture.context;
          ctx.save();
          ctx.globalCompositeOperation = 'overlay';
          ctx.globalAlpha = .68;
          ctx.drawImage(light.canvas, 0, 0);
          ctx.restore();
        }
        light.refresh();
        this.fieldLight = this.add.image(0, 0, lightKey).setOrigin(0).setDepth(2000)
          .setAlpha(.36).setBlendMode(Phaser.BlendModes.OVERLAY).setVisible(!this.battleMode);
      }
      texture?.refresh();
      this.cameras.main.setBounds(0, 0, map.width * 16, map.height * 16);
      if (entering) {
        this.previousPosition = '';
        for (const image of this.foreground) {
          const key = image.texture.key;
          image.destroy();
          this.textures.remove(key);
        }
        this.foreground = [];
        for (const piece of foregroundForMap(map.id)) {
          const key = `ms:foreground:${map.id}:${piece.id}`;
          const layer = this.textures.createCanvas(key, piece.width, piece.height);
          if (!layer) continue;
          paintForeground(layer.context, piece);
          layer.refresh();
          this.foreground.push(this.add.image(piece.x, piece.y, key).setOrigin(0).setDepth(piece.footY - 0.25));
        }
      }
    }
    private rebuildObjects(objects: MapObject[], tide: TideworksState): void {
      this.objects.forEach(o => { o.sprite.destroy(); o.shadow?.destroy(); }); this.objects = [];
      for (const data of objects) {
        const person = personArt(data.id, data.sprite);
        const peopleRow = PEOPLE.indexOf(person as typeof PEOPLE[number]);
        const creatureRow = CREATURES.indexOf(data.sprite as SpeciesId);
        const actor = peopleRow >= 0 || creatureRow >= 0;
        const objectTile = data.sprite === 'rift' && latest?.save.rifts['port-marche'] === 'sealed' ? 'stone' : data.id === 'tide-lattice' && latest?.save.questFlags.gate_opened === true ? 'bridge' : propArt(data.sprite);
        const texture = peopleRow >= 0 ? 'ms:people' : creatureRow >= 0 ? 'ms:creatures' : 'ms:tiles';
        const frame = peopleRow >= 0 ? humanFrame(peopleRow, data.direction ?? 'down', 1, 0, true) : creatureRow >= 0 ? creatureRow * 8 + CREATURE_DIRECTION[data.direction ?? 'down'] : Math.max(0, TILES.indexOf(objectTile as typeof TILES[number]));
        const x = data.x * 16 + 8, y = data.y * 16 + 16;
        const landmark = data.sprite === 'crane' ? 'crane' : data.id === 'gate-wheel' ? 'wheel' : null;
        let shadow: PhaserTypes.GameObjects.Ellipse | null = null;
        if (landmark === 'wheel') {
          shadow = this.add.ellipse(x + 3, y - 1, 16, 5, 0x102224, 0.32);
        } else if (actor) {
          shadow = this.add.ellipse(x, y - 1, 10, 3, 0x102224, 0.25);
        }
        shadow?.setDepth(y - 0.5);
        const area = paintedHits[data.id];
        const art = interactionArtKey(data, tide);
        let key: string = texture;
        let objectFrame: number | string | undefined = frame;
        if (landmark) { key = 'ms:scenery'; objectFrame = landmark; }
        if (art) { key = `ms:interaction:${art}`; objectFrame = undefined; }
        if (area) { key = 'ms:touch-tile'; objectFrame = undefined; }
        const sprite = this.add.sprite(x, y, key, objectFrame)
          .setOrigin(landmark === 'crane' ? 18 / SCENERY.crane.width : 0.5, 1).setDepth(y);
        if (area) {
          sprite.setInteractive({ hitArea: new Phaser.Geom.Rectangle(...area), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true });
        } else {
          sprite.setInteractive({ useHandCursor: true, pixelPerfect: Boolean(landmark) });
        }
        sprite.setData('interactionId', data.id);
        this.objects.push({ data, sprite, shadow });
      }
    }
    private setupBattle(session: GameSession): void {
      this.battleBeatKey = '';
      this.beatElapsedMs = 0;
      this.battleClockMs = 0;
      this.hitSide = null;
      this.battleStage?.destroy(); this.battleStage = null;
      this.battleSprites.forEach(s => s.destroy()); this.battleSprites = [];
      this.battleShadows.forEach(shadow => shadow.destroy()); this.battleShadows = [];
      this.background?.setVisible(!this.battleMode); this.objects.forEach(o => { o.sprite.setVisible(!this.battleMode); o.shadow?.setVisible(!this.battleMode); });
      this.foreground.forEach(image => image.setVisible(!this.battleMode));
      this.fieldLight?.setVisible(!this.battleMode);
      // Between the stage and portraits, so spray and currents never hide the art.
      this.effects?.setDepth(this.battleMode ? 8900 : 10000);
      this.game.canvas.dataset.scene = this.battleMode ? 'battle' : 'field';
      const scale = this.battleMode ? BATTLE_RENDER_SCALE : 1;
      const width = FIELD_SCREEN.width * scale, height = FIELD_SCREEN.height * scale;
      this.scale.resize(width, height);
      const camera = this.cameras.main.setViewport(0, 0, width, height).setZoom(scale);
      if (!this.battleMode || !session.save.battle) {
        const map = getMap(session.save);
        camera.setBounds(0, 0, map.width * 16, map.height * 16).centerOn(this.target.x, this.target.y - 8);
        return;
      }
      camera.removeBounds().centerOn(FIELD_SCREEN.width / 2, FIELD_SCREEN.height / 2);
      this.battleStage = this.add.graphics().setDepth(8000);
      mountBattleBackdrop(this, this.battleStage, session.save.battle.id, getMap(session.save).ambience === 'harbor');
      const shadows = prepareBattleShadows(this.textures);
      this.battleSprites = (['ally', 'enemy'] as const).map(side => {
        const foot = BATTLE_LANDING[side];
        if (shadows) {
          this.battleShadows.push(this.add.image(foot.x, foot.y - BATTLE_SHADOW_FOOT, shadows, 0)
            .setOrigin(0.5, 0).setDepth(8500).setScale(1 / scale));
        }
        return this.add.sprite(foot.x, foot.y, 'ms:battle', 0).setOrigin(0.5, 1).setScale(1 / scale).setFlipX(side === 'enemy').setDepth(9000);
      });
    }
    private updateBattle(session: GameSession): void {
      const battle = session.save.battle;
      if (!battle || this.battleSprites.length < 2) return;
      const playback = battle.playback;
      const key = playback ? `${battle.id}:${battle.turn}:${playback.index}` : '';
      if (key !== this.battleBeatKey) {
        this.battleBeatKey = key;
        this.beatElapsedMs = 0;
        this.hitSide = getBattleHitSide(battle);
      }
      // A resumed encounter can be paused before the first animation tick.
      this.drawBattle(session, 0);
    }
    private drawBattle(session: GameSession, delta: number): void {
      const battle = session.save.battle;
      if (!battle || !this.effects) return;
      const beat = getBattleBeat(battle);
      const activeIndex = beat?.activeIndex ?? battle.activeIndex;
      const ally = battle.allies[activeIndex];
      this.beatElapsedMs += Math.min(64, delta);
      this.battleClockMs += Math.min(64, delta);
      this.effects.clear();
      const reduced = session.save.settings.reducedMotion;
      const speed = session.save.settings.battleSpeed;
      if (this.game.canvas.dataset.battleBackdrop) paintBattleAmbience(this.effects, battle.id, this.battleClockMs, reduced);
      if (beat && battle.playback) {
        const prior = battle.playback.beats[battle.playback.index - 1];
        const secondPulse = prior?.kind === 'impact' && prior.side === beat.side;
        const defense = impactDefense(battle, this.hitSide);
        if (defense) paintBattleEffect(this.effects, defense, this.beatElapsedMs, true, false);
        paintBattleEffect(this.effects, beat, this.beatElapsedMs, reduced, secondPulse, speed);
      }
      for (const [index, sprite] of this.battleSprites.entries()) {
        const side = index === 0 ? 'ally' : 'enemy';
        const fighter = index === 0 ? ally : battle.enemy;
        const hp = index === 0 ? beat?.allyVitality[activeIndex] : beat?.enemyVitality;
        const conscious = (hp ?? fighter.vitality) > 0;
        const cue = fighterMotion(side, beat, this.hitSide);
        const pose = battlePose(side, cue, this.beatElapsedMs, reduced || (!conscious && cue === 'ready'), fighter.speciesId, speed, this.battleClockMs);
        const frame = battleFrame(fighter.speciesId, pose.cel);
        if (Number(sprite.frame.name) !== frame) sprite.setFrame(frame);
        const reaction = cue === 'hit' || (!conscious && beat?.kind === 'impact');
        const opacity = battleOpacity(conscious, reaction, this.beatElapsedMs, reduced);
        sprite.setPosition(pose.x, pose.y).setAlpha(opacity);
        const shadow = this.battleShadows[index];
        if (shadow) {
          const ground = BATTLE_LANDING[side].y;
          const lift = Math.max(0, ground - pose.y);
          const projectedFrame = shadowFrame(frame, side === 'enemy');
          if (Number(shadow.frame.name) !== projectedFrame) shadow.setFrame(projectedFrame);
          shadow.setPosition(pose.x + lift * 0.4, ground - BATTLE_SHADOW_FOOT)
            .setAlpha(opacity * (fighter.speciesId === 'gleamwing' ? 0.24 : 0.35) / (1 + lift * 0.12));
        }
        if (pose.spark && !beat?.cue) {
          const x = pose.x + (index === 0 ? 10 : -10), y = pose.y - 21;
          this.effects.fillStyle(0xffe6a0).fillRect(x - 3, y, 7, 1).fillRect(x, y - 3, 1, 7);
        }
        if (beat?.side === side) {
          const foot = BATTLE_LANDING[side];
          this.effects.fillStyle(index === 0 ? 0xb1dec6 : 0xe6bb8e, 0.9);
          this.effects.fillRect(foot.x - 6, foot.y + 1, 12, 1);
        }
      }
    }
    update(_now: number, delta: number): void {
      const session = latest;
      if (!session || !this.ready || disposed || paused || !this.tavian || !this.effects || !this.decorations) return;
      const reduced = session.save.settings.reducedMotion;
      this.decorations.clear();
      this.playerShadow?.setVisible(this.tavian.visible);
      this.companionShadow?.setVisible(Boolean(this.companion?.visible));
      if (this.battleMode) {
        this.drawBattle(session, delta);
        return;
      }
      // Scene-local time freezes with Start, hidden tabs and close-ups.
      this.fieldClockMs += Math.min(100, delta);
      const time = this.fieldClockMs;
      const map = getMap(session.save);
      const progress = reduced || !this.fieldStep ? 1 : Math.min(1, (time - this.moveStart) / WALK_STEP_MS);
      const foot = fieldFoot(this.from, this.target, progress);
      // Tap-to-walk commits the facing of a destination NPC on arrival.
      // Finish walking in the original direction before turning toward them.
      const facing = progress < 1 && this.fieldStep ? this.fieldStep.direction : this.talkFacing ?? session.save.player.facing;
      const frame = humanFrame(0, facing, progress, time, reduced);
      this.tavian.setPosition(foot.x, foot.y).setDepth(foot.y + 1);
      if (Number(this.tavian.frame.name) !== frame) this.tavian.setFrame(frame);
      const lift = strideLift(progress);
      this.tavian.setDisplayOrigin(8, 16 + lift);
      this.playerShadow?.setPosition(foot.x + 1, foot.y - 2).setScale(lift ? 0.8 : 1, 1).setDepth(foot.y - 0.5);
      this.cameras.main.centerOn(foot.x, foot.y - 8);
      if (this.companion?.visible) {
        const step = companionStep(this.companionFrom, this.companionTarget, this.target, progress);
        const species = session.save.party[0].speciesId;
        const cel = progress < 1 ? Math.floor(progress * 2) : creatureIdleCel(species, time, reduced);
        const frame = CREATURES.indexOf(species) * 8 + CREATURE_DIRECTION[this.companionFacing] + cel;
        if (Number(this.companion.frame.name) !== frame) this.companion.setFrame(frame);
        this.companion.setPosition(step.x, step.y).setDepth(step.y).setDisplayOrigin(8, 16 + step.lift);
        this.companionShadow?.setPosition(step.x, step.y - 2).setDepth(step.y - 0.5);
      }
      this.effects.clear();
      const view = this.cameras.main.worldView;
      paintEnvironmentMotion(this.decorations, map, view, time, {
        roadOpen: session.save.questFlags.road_wheel_open === true,
        pageFound: session.save.questFlags.page_found === true,
        gateOpened: session.save.questFlags.gate_opened === true,
        sluiceOpen: session.save.questFlags.sluice_open === true,
        riftSealed: session.save.rifts['port-marche'] === 'sealed', reducedMotion: reduced, paused,
      });
      if (this.fieldStep && !reduced) paintFootfall(this.decorations, this.fieldStep, time - this.moveStart);
      paintCastShadow(this.decorations, map.id, this.tavian.x, this.tavian.y);
      if (this.companion?.visible) paintCastShadow(this.decorations, map.id, this.companion.x, this.companion.y);
      const stop = options.walkDestination?.();
      if (stop) {
        const x = stop.x * 16 + 3, y = stop.y * 16 + 10;
        this.decorations.lineStyle(1, 0xf1d098, 0.9);
        this.decorations.strokeRect(x, y, 10, 3);
      }
      if (this.companion?.visible) paintSensePulse(this.effects, this.companion.x, this.companion.y - 5, time - this.senseStart, reduced);
      const approach = session.dialogue?.approach;
      if (!approach) this.approachKey = '';
      for (const o of this.objects) {
        if (o.sprite.texture.key === 'ms:creatures') {
          const species = o.data.sprite as SpeciesId;
          const cel = creatureIdleCel(species, time, reduced);
          const frame = CREATURES.indexOf(species) * 8 + CREATURE_DIRECTION[o.data.direction ?? 'down'] + cel;
          if (Number(o.sprite.frame.name) !== frame) o.sprite.setFrame(frame);
        }
        if (o.sprite.texture.key === 'ms:people' && o.data.id !== approach?.actor) {
          const row = PEOPLE.indexOf(personArt(o.data.id, o.data.sprite) as typeof PEOPLE[number]);
          const player = session.save.player;
          const facing = faceNeighbor(player.x - o.data.x, player.y - o.data.y, o.data.direction ?? 'down');
          const frame = humanFrame(row, facing, 1, time, reduced, o.data.x + o.data.y * 13);
          if (Number(o.sprite.frame.name) !== frame) o.sprite.setFrame(frame);
        }
        if (approach && o.data.id === approach.actor) {
          const key = approach.actor + ':' + approach.steps.length;
          if (this.approachKey !== key) { this.approachKey = key; this.approachElapsed = 0; }
          this.approachElapsed += delta;
          const progress = reduced ? 1 : Math.min(1, this.approachElapsed / WALK_STEP_MS);
          const direction = approach.steps[0], step = DELTAS[direction];
          const x = Math.round((o.data.x + step.x * progress) * 16) + 8;
          const y = Math.round((o.data.y + step.y * progress) * 16) + 16;
          const row = PEOPLE.indexOf(personArt(o.data.id, o.data.sprite) as typeof PEOPLE[number]);
          o.sprite.setPosition(x, y).setDepth(y).setFrame(humanFrame(row, direction, progress, time, reduced)).setDisplayOrigin(8, 16 + strideLift(progress));
          o.shadow?.setPosition(x, y - 1).setDepth(y - .5);
        }
        if (o.shadow && o.sprite.x >= view.left - 16 && o.sprite.x <= view.right + 16 &&
            o.sprite.y >= view.top - 16 && o.sprite.y <= view.bottom + 24) {
          paintCastShadow(this.decorations, map.id, o.sprite.x, o.sprite.y);
        }
        if (o.data.id === this.nearbyTarget) {
          const area = paintedHits[o.data.id];
          const x = o.data.x * 16 + (area ? Math.round(area[0] + area[2] / 2) : 8);
          const top = area ? o.data.y * 16 + area[1] : o.sprite.y - o.sprite.height;
          const bob = !reduced && Math.floor(time / 390) % 2 ? 1 : 0;
          const y = Math.max(Math.round(view.top) + 2, top - 6 - bob);
          this.effects.fillStyle(0x263638, 1).fillTriangle(x - 4, y, x + 4, y, x, y + 5);
          this.effects.fillStyle(0xf0cc81, 1).fillTriangle(x - 2, y + 1, x + 2, y + 1, x, y + 3);
        }
        const sensed = o.data.id === 'road-stone' ? session.save.questFlags.road_stone
          : o.data.id === 'road-rail' ? session.save.questFlags.road_rail
          : o.data.id === 'sense-eddy' ? session.save.questFlags.current_eddy : session.save.questFlags.current_channel;
        if (o.data.kind === 'sense' && !sensed && session.save.party.length > 0) {
          this.effects.lineStyle(1, 0x9FD6B1, 0.7);
          const radius = reduced ? 9 : 6 + Math.floor(time / 180) % 5;
          this.effects.strokeEllipse(o.data.x * 16 + 8, o.data.y * 16 + 10, radius * 2, radius);
        }
        if (o.data.id !== this.nearbyTarget && ['clue', 'pickup', 'crystal'].includes(o.data.kind)) {
          const x = o.sprite.x, y = o.sprite.y - 18;
          const glint = reduced ? 0 : Math.floor(time / 120 + o.data.x * 3 + o.data.y) % 19;
          this.effects.fillStyle(0x364343, .9).fillRect(x - 2, y - 2, 4, 4);
          if (glint < 3) {
            const reach = glint === 1 ? 4 : 2;
            this.effects.fillStyle(0xffdc81, 1);
            this.effects.fillRect(x - reach, y - 1, 2 * reach, 2);
            this.effects.fillRect(x - 1, y - reach, 2, 2 * reach);
          }
          this.effects.fillStyle(0xfffde1, 1).fillRect(x - 1, y - 1, 2, 2);
        }
      }
      if (session.save.seal.active && options.sealRing) this.drawSeal(this.time.now, reduced);
    }
    private drawSeal(time: number, reduced: boolean): void {
      if (!this.effects) return;
      const cx = this.target.x, cy = this.target.y - 30;
      this.effects.fillStyle(0x102224, 0.68); this.effects.fillCircle(cx, cy, 39);
      this.effects.lineStyle(2, 0x9FD6B1, 1); this.effects.strokeCircle(cx, cy, 30);
      this.effects.lineStyle(1, 0xE8E1C6, 0.9); this.effects.strokeCircle(cx, cy, reduced ? 30 : 8 + sealPhase(time) * 31);
      for (let i = 0; i < 3; i++) { this.effects.fillStyle(i < (latest?.save.seal.pulses ?? 0) ? 0x9FD6B1 : 0x30474A); this.effects.fillRect(cx - 10 + i * 8, cy + 1, 5, 5); }
    }
  }
  function registerScene(scene: PortMarcheScene) { currentScene = scene; }
  const game = new Phaser.Game({
    type: Phaser.CANVAS, parent, width: FIELD_SCREEN.width, height: FIELD_SCREEN.height, backgroundColor: '#102224',
    pixelArt: true, roundPixels: true, antialias: false, banner: false, autoFocus: false,
    audio: { noAudio: true }, input: { keyboard: false }, scene: PortMarcheScene,
    callbacks: {
      preBoot(game) {
        // Phaser counts cancelled image decodes as ready. WebKit can cancel both
        // built-ins on reload, leaving the engine's internal stamp without a frame.
        // Register before Phaser's own READY listener, even for a closing view.
        game.textures.once(Phaser.Textures.Events.READY, () => {
          if (!game.textures.exists('__DEFAULT')) game.textures.createCanvas('__DEFAULT', 32, 32);
        });
      },
    },
    fps: { target: 60 }, render: { antialias: false, pixelArt: true, roundPixels: true },
  });
  const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (!disposed && game.isBooted) game.scale.updateBounds(); }) : null;
  resizeObserver?.observe(parent);
  bootTimer = setTimeout(() => { if (!disposed && !currentScene) options.onError?.('The harbor is taking too long to load. Retry to reopen the scene.'); }, 18000);
  const view: MesomonView = {
    update(session) { latest = session; currentScene?.apply(session); },
    pause(next) { paused = next; if (!currentScene) return; if (next) currentScene.scene.pause(); else currentScene.scene.resume(); },
    sealAccuracy() { if (latest?.save.settings.reducedMotion || latest?.save.settings.sealAssist) return 1; return Math.max(0, 1 - Math.abs(sealPhase(currentScene?.time.now ?? 0) - 22 / 31) / 0.3); },
    destroy() {
      if (disposed) return;
      disposed = true; resizeObserver?.disconnect(); if (bootTimer) clearTimeout(bootTimer); bootTimer = null;
      options.signal?.removeEventListener('abort', abort); currentScene = null; latest = null;
      game.destroy(true);
    },
  };
  function abort() { view.destroy(); }
  options.signal?.addEventListener('abort', abort, { once: true });
  if (options.signal?.aborted) view.destroy();
  return view;
}
