import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import * as THREE from 'three';
import {
  Coffee, Sparkles, Flame, MessageCircle, Bookmark, Flag, Share2, Search,
  Volume2, VolumeX, Sliders, Palette, Shield, Bell, User, Plus, X, Check,
  ChevronDown, ChevronUp, ChevronRight, ChevronLeft, Clock, Trash2, Edit3,
  Eye, EyeOff, Heart, Star, Send, Image as ImageIcon, BarChart2, Smile,
  Compass, Home, Users, TrendingUp, Award, AlertTriangle, Lock, Unlock,
  RefreshCw, Download, Upload, Menu, Layers, Zap, Moon, Sun, Wind, CloudRain,
  Music, FileText, CheckCircle, XCircle, Filter, ArrowUp, Maximize2, Minimize2
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, updateDoc, deleteDoc, onSnapshot } from 'firebase/firestore';
import { productionFirebaseConfig, postRef as livePostRef, commentRef, liveQuery,
  commentsQuery, hydrateReactions, normalizeComments, publishPost, publishComment,
  reportContent, toggleLiveReaction, voteLive } from './liveBackend.js';

// ============================================================================
// 1. SAFE FIREBASE INITIALIZATION (WITH LOCAL DEMO MODE FALLBACK)
// ============================================================================
let firebaseApp = null;
let firebaseAuth = null;
let firebaseDb = null;
let isFirebaseConfigured = false;
const envConfig = {
  apiKey: import.meta.env?.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env?.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env?.VITE_FIREBASE_WEB_APP_ID
};

try {
  const supplied = typeof __firebase_config !== 'undefined' && __firebase_config
    ? __firebase_config : (envConfig.apiKey ? envConfig : (import.meta.env.PROD ? productionFirebaseConfig : null));
  if (supplied) {
    const parsedConfig = typeof supplied === 'string' ? JSON.parse(supplied) : supplied;
    if (parsedConfig && parsedConfig.apiKey) {
      firebaseApp = initializeApp(parsedConfig);
      firebaseAuth = getAuth(firebaseApp);
      firebaseDb = getFirestore(firebaseApp);
      isFirebaseConfigured = true;
    }
  }
} catch (err) {
  console.warn('Firebase not configured; activating Local Demo Mode:', err);
  isFirebaseConfigured = false;
}

// Browser-only demo persistence. Live confessions remain Firestore-owned.
const LOCAL_KEY = 'spill-the-tea-v2:';
function readLocal(key, fallback) {
  try {
    const item = localStorage.getItem(LOCAL_KEY + key);
    return item === null ? (typeof fallback === 'function' ? fallback() : fallback) : JSON.parse(item);
  } catch {
    return typeof fallback === 'function' ? fallback() : fallback;
  }
}
function useLocalState(key, fallback) {
  const [value, setValue] = useState(() => readLocal(key, fallback));
  useEffect(() => {
    try { localStorage.setItem(LOCAL_KEY + key, JSON.stringify(value)); }
    catch (error) { console.warn('Local storage unavailable or full:', error); }
  }, [key, value]);
  return [value, setValue];
}
const uniqueId = (prefix) => prefix + '-' + (globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2));
function toggleReaction(item, reactionId, userId) {
  const userReactions = { ...(item.userReactions || {}) };
  const reactions = { ...(item.reactions || {}) };
  const previous = userReactions[userId];
  if (previous) reactions[previous] = Math.max(0, (reactions[previous] || 0) - 1);
  if (previous === reactionId) delete userReactions[userId];
  else {
    userReactions[userId] = reactionId;
    reactions[reactionId] = (reactions[reactionId] || 0) + 1;
  }
  return { ...item, reactions, userReactions };
}

// ============================================================================
// 2. DESIGN TOKENS, THEMES, CATEGORIES, REACTIONS, DRINKS, ROOMS & STICKERS
// ============================================================================
const THEMES = {
  midnight: {
    id: 'midnight',
    name: 'Midnight Café',
    desc: 'Dark purple, warm amber lights, rain-covered windows',
    bg: '#121017',
    surface: 'rgba(20, 12, 36, 0.84)',
    surfaceSolid: '#1a112b',
    accent: '#ff3d9a',
    accent2: '#ffb347',
    burgundy: '#4a122c',
    text: '#f7f1ff',
    muted: '#b4a5cc',
    border: 'rgba(255, 179, 71, 0.22)',
    three: {
      bg: 0x0d0818, fog: 0x120a22, ambient: 0x4b2e6b, ambientInt: 0.9,
      pendant: 0xffb347, neon1: 0xff3d9a, neon2: 0xffb347,
      wood: 0x3b231c, wall: 0x1e1330, floor: 0x17101f, weather: 'rain'
    },
    soundPreset: { rain: 0.45, cafe: 0.3, piano: 0.25 }
  },
  cyber: {
    id: 'cyber',
    name: 'Cyber Acid',
    desc: 'Neon green, electric purple, futuristic digital sparks',
    bg: '#090612',
    surface: 'rgba(14, 9, 28, 0.86)',
    surfaceSolid: '#120b24',
    accent: '#39ff14',
    accent2: '#b026ff',
    burgundy: '#2b0d47',
    text: '#effff2',
    muted: '#9db8a8',
    border: 'rgba(57, 255, 20, 0.28)',
    three: {
      bg: 0x06030d, fog: 0x0d0521, ambient: 0x5c1f99, ambientInt: 1.0,
      pendant: 0x39ff14, neon1: 0x39ff14, neon2: 0xb026ff,
      wood: 0x1c1a2e, wall: 0x110b24, floor: 0x0b0816, weather: 'cyber'
    },
    soundPreset: { lofi: 0.45, cafe: 0.15 }
  },
  lofi: {
    id: 'lofi',
    name: 'Anime Lo-Fi',
    desc: 'Pastel sunset, golden-hour warmth, drifting sakura',
    bg: '#1c1528',
    surface: 'rgba(38, 28, 56, 0.84)',
    surfaceSolid: '#2b1f40',
    accent: '#ff8fb1',
    accent2: '#ffd180',
    burgundy: '#5c2a4d',
    text: '#fff6fa',
    muted: '#d4b8cc',
    border: 'rgba(255, 143, 177, 0.3)',
    three: {
      bg: 0x261736, fog: 0x382047, ambient: 0xc27ba0, ambientInt: 1.1,
      pendant: 0xffd180, neon1: 0xff8fb1, neon2: 0x9be7ff,
      wood: 0x5c3d35, wall: 0x3b264d, floor: 0x2a1c36, weather: 'sakura'
    },
    soundPreset: { lofi: 0.5, wind: 0.2 }
  },
  pink: {
    id: 'pink',
    name: 'Pink Gossip Club',
    desc: 'Glamorous rose-pink interior, gold accents, bokeh',
    bg: '#1f0d19',
    surface: 'rgba(46, 16, 36, 0.84)',
    surfaceSolid: '#331127',
    accent: '#ff4da6',
    accent2: '#ffd700',
    burgundy: '#6e1645',
    text: '#fff0f7',
    muted: '#e0a8c5',
    border: 'rgba(255, 215, 0, 0.28)',
    three: {
      bg: 0x240b1b, fog: 0x361028, ambient: 0xb84a82, ambientInt: 1.0,
      pendant: 0xffd700, neon1: 0xff4da6, neon2: 0xffd700,
      wood: 0x4d1f36, wall: 0x3d142c, floor: 0x290e1e, weather: 'bokeh'
    },
    soundPreset: { cafe: 0.4, piano: 0.3 }
  },
  academia: {
    id: 'academia',
    name: 'Dark Academia',
    desc: 'Vintage library, flickering candles, warm mahogany',
    bg: '#140f0c',
    surface: 'rgba(30, 22, 16, 0.88)',
    surfaceSolid: '#211812',
    accent: '#d99b52',
    accent2: '#a84a32',
    burgundy: '#3d1c14',
    text: '#f5ece1',
    muted: '#bfa993',
    border: 'rgba(217, 155, 82, 0.28)',
    three: {
      bg: 0x120d09, fog: 0x1c140e, ambient: 0x6b4c35, ambientInt: 0.85,
      pendant: 0xffa742, neon1: 0xd99b52, neon2: 0xff7b29,
      wood: 0x362013, wall: 0x24170f, floor: 0x1a110b, weather: 'embers'
    },
    soundPreset: { fire: 0.5, rain: 0.25, piano: 0.2 }
  },
  tokyo: {
    id: 'tokyo',
    name: 'Rainy Tokyo',
    desc: 'Nighttime city windows, heavy rain, cyan & magenta neon',
    bg: '#0b101d',
    surface: 'rgba(13, 21, 38, 0.86)',
    surfaceSolid: '#111b30',
    accent: '#00e5ff',
    accent2: '#ff2a85',
    burgundy: '#2c143b',
    text: '#ebf8ff',
    muted: '#93b2cc',
    border: 'rgba(0, 229, 255, 0.28)',
    three: {
      bg: 0x080d1a, fog: 0x0e182e, ambient: 0x2e4a7d, ambientInt: 0.9,
      pendant: 0x00e5ff, neon1: 0x00e5ff, neon2: 0xff2a85,
      wood: 0x232a3b, wall: 0x131d33, floor: 0x0c1321, weather: 'rain'
    },
    soundPreset: { rain: 0.6, lofi: 0.3 }
  },
  autumn: {
    id: 'autumn',
    name: 'Cozy Autumn',
    desc: 'Falling amber leaves, golden lighting, warm spice',
    bg: '#1a110b',
    surface: 'rgba(41, 24, 14, 0.86)',
    surfaceSolid: '#2e1b10',
    accent: '#ff7b29',
    accent2: '#f5c242',
    burgundy: '#592314',
    text: '#fff5eb',
    muted: '#d4b094',
    border: 'rgba(255, 123, 41, 0.3)',
    three: {
      bg: 0x1c1008, fog: 0x2b180c, ambient: 0x8c5228, ambientInt: 1.0,
      pendant: 0xffb347, neon1: 0xff7b29, neon2: 0xf5c242,
      wood: 0x4a2915, wall: 0x331c0e, floor: 0x24130a, weather: 'leaves'
    },
    soundPreset: { fire: 0.45, wind: 0.3, cafe: 0.2 }
  },
  winter: {
    id: 'winter',
    name: 'Winter Wonderland',
    desc: 'Snowy windows, warm fireplace embers, festive glow',
    bg: '#0d1521',
    surface: 'rgba(18, 29, 46, 0.86)',
    surfaceSolid: '#152236',
    accent: '#7dd3fc',
    accent2: '#fb923c',
    burgundy: '#3b1d2e',
    text: '#f0f9ff',
    muted: '#a3bfd6',
    border: 'rgba(125, 211, 252, 0.28)',
    three: {
      bg: 0x0b1524, fog: 0x132238, ambient: 0x5c7fa3, ambientInt: 1.0,
      pendant: 0xffa952, neon1: 0x7dd3fc, neon2: 0xfb923c,
      wood: 0x382820, wall: 0x1b2b42, floor: 0x131f30, weather: 'snow'
    },
    soundPreset: { fire: 0.55, wind: 0.35 }
  }
};

const CATEGORIES = [
  'Confessions', 'Secrets', 'Funny stories', 'Relationship experiences',
  'Unpopular opinions', 'Questions', 'University stories', 'Workplace experiences',
  'Random thoughts', 'Advice requests', 'Personal achievements', 'Everyday drama'
];

const MOODS = [
  { id: 'spilling', label: 'Spilling Tea', emoji: '☕' },
  { id: 'chaotic', label: 'Chaotic', emoji: '🌀' },
  { id: 'reflective', label: 'Late-Night Deep', emoji: '🌙' },
  { id: 'wholesome', label: 'Wholesome', emoji: '✨' },
  { id: 'dramatic', label: 'Dramatic', emoji: '🎭' },
  { id: 'venting', label: 'Venting', emoji: '🔥' }
];

const REACTIONS = [
  { id: 'spill', emoji: '☕', label: 'Spill more', anim: 'splash' },
  { id: 'listen', emoji: '👀', label: "I'm listening", anim: 'pulse' },
  { id: 'cry', emoji: '😭', label: "I'm crying", anim: 'float' },
  { id: 'laugh', emoji: '😂', label: "That's hilarious", anim: 'bounce' },
  { id: 'dead', emoji: '💀', label: "I'm dead", anim: 'shake' },
  { id: 'love', emoji: '❤️', label: 'Sending love', anim: 'hearts' },
  { id: 'shock', emoji: '😳', label: 'No way', anim: 'expand' },
  { id: 'hot', emoji: '🔥', label: "That's hot", anim: 'flames' },
  { id: 'mind', emoji: '🤯', label: 'Mind blown', anim: 'burst' },
  { id: 'hug', emoji: '🫂', label: 'Virtual hug', anim: 'pulse' },
  { id: 'drama', emoji: '🍿', label: 'Here for the drama', anim: 'popcorn' },
  { id: 'wholesome', emoji: '🥹', label: "That's wholesome", anim: 'hearts' }
];

const POLL_TYPES = [
  'Yes or No', 'Multiple Choice', 'Would You Rather', 'Rate This Situation',
  'Agree or Disagree', 'Who Is Wrong?', 'Relationship Dilemma', 'Community Debate'
];

const LIFETIMES = [
  { hours: 1, label: '1 Hour', desc: 'Fleeting whisper' },
  { hours: 6, label: '6 Hours', desc: 'Late-night shift' },
  { hours: 12, label: '12 Hours', desc: 'Until dawn' },
  { hours: 24, label: '24 Hours', desc: 'Full café cycle (default)' }
];

const DRINKS = [
  { id: 'black_tea', name: 'Black Tea', color: '#8b3a1a', steam: true, desc: 'Bold amber Assam brew' },
  { id: 'pakistani_chai', name: 'Pakistani Chai', color: '#c4864b', steam: true, desc: 'Spiced cardamom karak chai' },
  { id: 'matcha', name: 'Matcha', color: '#6ca346', steam: true, desc: 'Ceremonial whisked green' },
  { id: 'green_tea', name: 'Green Tea', color: '#a8c256', steam: true, desc: 'Delicate jasmine sencha' },
  { id: 'coffee', name: 'Coffee', color: '#3b2114', steam: true, desc: 'Midnight dark roast' },
  { id: 'cappuccino', name: 'Cappuccino', color: '#a67653', steam: true, desc: 'Velvety espresso foam' },
  { id: 'hot_chocolate', name: 'Hot Chocolate', color: '#5c331e', steam: true, desc: 'Rich Belgian cocoa' },
  { id: 'strawberry_milk', name: 'Strawberry Milk Tea', color: '#f29cb8', steam: false, desc: 'Sweet berry cream tea' },
  { id: 'bubble_tea', name: 'Bubble Tea', color: '#d4a373', steam: false, desc: 'Brown sugar milk tea + boba' },
  { id: 'iced_coffee', name: 'Iced Coffee', color: '#6b4226', steam: false, desc: 'Chilled cold brew over ice' }
];

const CUP_STYLES = [
  { id: 'teacup', label: 'Porcelain Teacup' },
  { id: 'mug', label: 'Cozy Ceramic Mug' },
  { id: 'glass', label: 'Tall Café Glass' },
  { id: 'boba', label: 'Boba Tumbler' }
];

const TOPPINGS = [
  { id: 'none', label: 'None' },
  { id: 'boba', label: 'Tapioca Boba' },
  { id: 'whip', label: 'Whipped Cream' },
  { id: 'cinnamon', label: 'Cinnamon Dust' },
  { id: 'marshmallow', label: 'Marshmallows' },
  { id: 'strawberry', label: 'Fresh Strawberry' },
  { id: 'matcha_foam', label: 'Matcha Foam' }
];

const CUP_DECOS = [
  { id: 'gold_rim', label: 'Gold Rim' },
  { id: 'stars', label: 'Midnight Stars' },
  { id: 'hearts', label: 'Pink Hearts' },
  { id: 'minimal', label: 'Minimalist' }
];

const COMMUNITY_ROOMS = [
  { id: 'relationship', name: 'Relationship Drama', cat: 'Relationship experiences', accent: '#ff4d8d', emoji: '💔', desc: 'Situationships, green flags, and midnight realizations.', sound: 'piano' },
  { id: 'university', name: 'University Life', cat: 'University stories', accent: '#60a5fa', emoji: '🎓', desc: 'Library all-nighters, campus crushes, and exam survival.', sound: 'lofi' },
  { id: 'workplace', name: 'Workplace Tea', cat: 'Workplace experiences', accent: '#fbbf24', emoji: '💼', desc: 'Slack chaos, quiet quitting, and office mysteries.', sound: 'cafe' },
  { id: 'midnight', name: 'Midnight Thoughts', cat: 'Random thoughts', accent: '#a78bfa', emoji: '🌌', desc: '3 AM philosophy and quiet existential musings.', sound: 'rain' },
  { id: 'funny', name: 'Funny Confessions', cat: 'Funny stories', accent: '#34d399', emoji: '😂', desc: 'Secondhand embarrassment and legendary blunders.', sound: 'cafe' },
  { id: 'unpopular', name: 'Unpopular Opinions', cat: 'Unpopular opinions', accent: '#f97316', emoji: '🌶️', desc: 'Spicy takes served hot. Keep it civil.', sound: 'fire' },
  { id: 'friendship', name: 'Friendship Corner', cat: 'Everyday drama', accent: '#f472b6', emoji: '🫶', desc: 'Bestie lore, group chat politics, and loyalty.', sound: 'lofi' },
  { id: 'wholesome', name: 'Wholesome Stories', cat: 'Personal achievements', accent: '#4ade80', emoji: '🌻', desc: 'Small wins, kind strangers, and warm tea energy.', sound: 'piano' },
  { id: 'chaos', name: 'Random Chaos', cat: 'Confessions', accent: '#e879f9', emoji: '⚡', desc: 'Unpredictable plot twists from everyday life.', sound: 'lofi' },
  { id: 'advice', name: 'Advice Lounge', cat: 'Advice requests', accent: '#38bdf8', emoji: '🧭', desc: 'Ask the café regulars for honest perspective.', sound: 'rain' },
  { id: 'gaming', name: 'Gaming Corner', cat: 'Questions', accent: '#22d3ee', emoji: '🎮', desc: 'Late-night lobbies, rage quits, and co-op memories.', sound: 'lofi' },
  { id: 'abroad', name: 'Life Abroad', cat: 'Secrets', accent: '#fb7185', emoji: '✈️', desc: 'Culture shock, homesickness, and new city stories.', sound: 'wind' }
];

const DAILY_PROMPTS = [
  "What's a secret you've never told your closest friend?",
  "What would you admit if no one could ever trace it back to you?",
  "Have you ever pretended to be happy for someone while feeling jealous?",
  "What truth about a past relationship have you never shared?",
  "What's something you've done that you still feel guilty about?"
];

// ============================================================================
// 3. 60 ORIGINAL ANIMATED SVG/CSS STICKERS (12 CATEGORIES x 5 STICKERS)
// ============================================================================
const STICKER_CATEGORIES = [
  'Drama', 'Reactions', 'Tea and coffee', 'Cute', 'Sarcasm', 'Romance',
  'Sadness', 'Friendship', 'Chaos', 'Celebration', 'Anime-inspired', 'Internet humor'
];

const STICKER_SPECS = [
  // Drama (5)
  ['dr1', 'Drama', 'Tea Spilled', '#ff3d9a', '#ffb347', 'cup', 'bounce'],
  ['dr2', 'Drama', 'Plot Twist', '#a855f7', '#ff3d9a', 'bolt', 'spin'],
  ['dr3', 'Drama', 'Popcorn Ready', '#fbbf24', '#ef4444', 'star', 'wiggle'],
  ['dr4', 'Drama', 'Mask Off', '#ec4899', '#8b5cf6', 'mask', 'float'],
  ['dr5', 'Drama', 'Mic Drop', '#f43f5e', '#38bdf8', 'mic', 'pulse'],
  // Reactions (5)
  ['re1', 'Reactions', 'Shooketh', '#38bdf8', '#facc15', 'eyes', 'shake'],
  ['re2', 'Reactions', 'Mind Blown', '#f97316', '#ec4899', 'burst', 'pulse'],
  ['re3', 'Reactions', 'Side Eye', '#a3e635', '#14b8a6', 'eyes', 'wiggle'],
  ['re4', 'Reactions', 'No Way!', '#fb7185', '#fde047', 'bolt', 'bounce'],
  ['re5', 'Reactions', 'Chef Kiss', '#ffb347', '#ff3d9a', 'sparkle', 'float'],
  // Tea and coffee (5)
  ['tc1', 'Tea and coffee', 'Steaming Cup', '#ffb347', '#fff1d6', 'cup', 'float'],
  ['tc2', 'Tea and coffee', 'Boba Love', '#d4a373', '#ff8fb1', 'boba', 'bounce'],
  ['tc3', 'Tea and coffee', 'Matcha Zen', '#6ca346', '#bef264', 'leaf', 'float'],
  ['tc4', 'Tea and coffee', '3AM Espresso', '#78350f', '#fbbf24', 'cup', 'shake'],
  ['tc5', 'Tea and coffee', 'Chai Time', '#c4864b', '#f97316', 'cup', 'wiggle'],
  // Cute (5)
  ['cu1', 'Cute', 'Blush Cloud', '#ff8fb1', '#fce7f3', 'cloud', 'float'],
  ['cu2', 'Cute', 'Cozy Cat', '#f9a8d4', '#fde047', 'cat', 'wiggle'],
  ['cu3', 'Cute', 'Tiny Star', '#fde047', '#ff8fb1', 'star', 'spin'],
  ['cu4', 'Cute', 'Warm Hug', '#fb7185', '#fed7aa', 'heart', 'pulse'],
  ['cu5', 'Cute', 'Sleepy Moon', '#c4b5fd', '#fef08a', 'moon', 'float'],
  // Sarcasm (5)
  ['sa1', 'Sarcasm', 'Sure Jan', '#94a3b8', '#f43f5e', 'eyes', 'wiggle'],
  ['sa2', 'Sarcasm', 'Slow Clap', '#fbbf24', '#a855f7', 'sparkle', 'bounce'],
  ['sa3', 'Sarcasm', 'This Is Fine', '#f97316', '#ef4444', 'flame', 'shake'],
  ['sa4', 'Sarcasm', 'Noted.', '#38bdf8', '#818cf8', 'note', 'float'],
  ['sa5', 'Sarcasm', 'Cool Story', '#2dd4bf', '#f472b6', 'cup', 'wiggle'],
  // Romance (5)
  ['ro1', 'Romance', 'Butterflies', '#ff4da6', '#ffd180', 'heart', 'float'],
  ['ro2', 'Romance', 'Love Note', '#fb7185', '#fff1f2', 'note', 'wiggle'],
  ['ro3', 'Romance', 'Crush Alert', '#f43f5e', '#facc15', 'heart', 'pulse'],
  ['ro4', 'Romance', 'Red Flag?', '#ef4444', '#fca5a5', 'bolt', 'shake'],
  ['ro5', 'Romance', 'Green Flag', '#4ade80', '#bbf7d0', 'sparkle', 'bounce'],
  // Sadness (5)
  ['sd1', 'Sadness', 'Rainy Window', '#60a5fa', '#bae6fd', 'cloud', 'float'],
  ['sd2', 'Sadness', 'Tiny Tear', '#38bdf8', '#c4b5fd', 'drop', 'bounce'],
  ['sd3', 'Sadness', 'Deep Sigh', '#94a3b8', '#cbd5e1', 'cloud', 'pulse'],
  ['sd4', 'Sadness', 'Lonely Mug', '#818cf8', '#e2e8f0', 'cup', 'float'],
  ['sd5', 'Sadness', 'Healing Soon', '#c084fc', '#f9a8d4', 'heart', 'pulse'],
  // Friendship (5)
  ['fr1', 'Friendship', 'Bestie Energy', '#f472b6', '#fde047', 'star', 'bounce'],
  ['fr2', 'Friendship', 'Group Chat', '#34d399', '#60a5fa', 'bubble', 'wiggle'],
  ['fr3', 'Friendship', 'Ride or Die', '#fb923c', '#f43f5e', 'bolt', 'pulse'],
  ['fr4', 'Friendship', 'Tea Date', '#ffb347', '#ff8fb1', 'cup', 'float'],
  ['fr5', 'Friendship', 'Got Your Back', '#4ade80', '#38bdf8', 'heart', 'pulse'],
  // Chaos (5)
  ['ch1', 'Chaos', 'Gremlin Mode', '#a3e635', '#a855f7', 'bolt', 'shake'],
  ['ch2', 'Chaos', 'Dumpster Fire', '#f97316', '#ef4444', 'flame', 'wiggle'],
  ['ch3', 'Chaos', 'Zero Chill', '#ff3d9a', '#00e5ff', 'burst', 'spin'],
  ['ch4', 'Chaos', '3AM Decisions', '#c084fc', '#fbbf24', 'moon', 'shake'],
  ['ch5', 'Chaos', 'Unhinged', '#f43f5e', '#39ff14', 'sparkle', 'bounce'],
  // Celebration (5)
  ['ce1', 'Celebration', 'Big Win!', '#facc15', '#ff3d9a', 'star', 'bounce'],
  ['ce2', 'Celebration', 'Confetti Pop', '#38bdf8', '#f472b6', 'burst', 'pulse'],
  ['ce3', 'Celebration', 'Cheers!', '#ffb347', '#fde047', 'cup', 'wiggle'],
  ['ce4', 'Celebration', 'Main Character', '#e879f9', '#38bdf8', 'sparkle', 'spin'],
  ['ce5', 'Celebration', 'Proud of You', '#4ade80', '#fde047', 'heart', 'float'],
  // Anime-inspired (5)
  ['an1', 'Anime-inspired', 'Sakura Drift', '#ff8fb1', '#fff0f6', 'leaf', 'float'],
  ['an2', 'Anime-inspired', 'Nani?!', '#ef4444', '#facc15', 'bolt', 'shake'],
  ['an3', 'Anime-inspired', 'Kawaii Spark', '#f9a8d4', '#93c5fd', 'sparkle', 'spin'],
  ['an4', 'Anime-inspired', 'Lo-Fi Beats', '#a78bfa', '#ff8fb1', 'mic', 'pulse'],
  ['an5', 'Anime-inspired', 'Senpai Noticed', '#fb7185', '#fde047', 'eyes', 'bounce'],
  // Internet humor (5)
  ['in1', 'Internet humor', 'Ratioed', '#00e5ff', '#ff2a85', 'bolt', 'shake'],
  ['in2', 'Internet humor', 'Touch Grass', '#4ade80', '#a3e635', 'leaf', 'wiggle'],
  ['in3', 'Internet humor', 'Delulu', '#e879f9', '#fde047', 'cloud', 'float'],
  ['in4', 'Internet humor', 'No Thoughts', '#93c5fd', '#f9a8d4', 'bubble', 'pulse'],
  ['in5', 'Internet humor', 'Peak Fiction', '#fbbf24', '#ff3d9a', 'star', 'spin']
];

const STICKERS = STICKER_SPECS.map(([id, category, name, c1, c2, shape, anim]) => ({
  id, category, name, c1, c2, shape, anim
}));

// ============================================================================
// 4. PROCEDURAL WEB AUDIO ENGINE (ZERO EXTERNAL FILES, USER-GATED)
// ============================================================================
class CafeSoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = true;
    this.initialized = false;
    this.channels = {};
    this.volumes = {
      cafe: 0.25,
      rain: 0.35,
      piano: 0.2,
      lofi: 0.2,
      fire: 0.15,
      wind: 0.15,
      sfx: 0.6
    };
    this.pianoInterval = null;
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.7;
      this.master.connect(this.ctx.destination);

      const makeNoiseBuffer = (seconds = 3) => {
        const len = this.ctx.sampleRate * seconds;
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          data[i] = (lastOut + 0.04 * white) / 1.04;
          lastOut = data[i];
          data[i] *= 2.5;
        }
        return buf;
      };

      const noiseBuf = makeNoiseBuffer(3);

      const createFilteredNoise = (key, filterType, freq, q = 1) => {
        const src = this.ctx.createBufferSource();
        src.buffer = noiseBuf;
        src.loop = true;
        const filter = this.ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = freq;
        filter.Q.value = q;
        const gain = this.ctx.createGain();
        gain.gain.value = this.volumes[key] * 0.25;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);
        src.start();
        this.channels[key] = gain;
      };

      createFilteredNoise('rain', 'bandpass', 1400, 0.7);
      createFilteredNoise('cafe', 'lowpass', 420, 0.8);
      createFilteredNoise('fire', 'bandpass', 650, 1.8);
      createFilteredNoise('wind', 'bandpass', 300, 3.0);

      // Soft lo-fi warm pad
      const lofiGain = this.ctx.createGain();
      lofiGain.gain.value = this.volumes.lofi * 0.08;
      lofiGain.connect(this.master);
      [130.81, 164.81, 196.0, 246.94].forEach((freq) => {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 500;
        osc.connect(f);
        f.connect(lofiGain);
        osc.start();
      });
      this.channels.lofi = lofiGain;

      // Soft generative piano notes
      const pianoGain = this.ctx.createGain();
      pianoGain.gain.value = this.volumes.piano * 0.22;
      pianoGain.connect(this.master);
      this.channels.piano = pianoGain;

      const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
      this.pianoInterval = setInterval(() => {
        if (this.muted || !this.ctx || this.ctx.state !== 'running' || this.volumes.piano <= 0.02) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = scale[Math.floor(Math.random() * scale.length)];
        env.gain.setValueAtTime(0.001, now);
        env.gain.exponentialRampToValueAtTime(0.35, now + 0.04);
        env.gain.exponentialRampToValueAtTime(0.0008, now + 2.6);
        osc.connect(env);
        env.connect(pianoGain);
        osc.start(now);
        osc.stop(now + 2.7);
      }, 2800);

      this.initialized = true;
    } catch (e) {
      console.warn('Web Audio unavailable:', e);
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (!muted && !this.initialized) this.init();
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.7, this.ctx.currentTime, 0.08);
    }
  }

  setVolume(key, val) {
    this.volumes[key] = val;
    if (!this.channels[key] || !this.ctx) return;
    const mult = key === 'lofi' ? 0.08 : key === 'piano' ? 0.22 : 0.25;
    this.channels[key].gain.setTargetAtTime(val * mult, this.ctx.currentTime, 0.08);
  }

  playSfx(type) {
    if (this.muted || this.volumes.sfx <= 0.01) return;
    if (!this.initialized) this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.connect(this.master);

    if (type === 'pour') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.7);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18 * this.volumes.sfx, now + 0.1);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(g);
      osc.start(now);
      osc.stop(now + 0.8);
    } else if (type === 'cup') {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.12);
      g.gain.setValueAtTime(0.25 * this.volumes.sfx, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(g);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (type === 'paper') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(900, now);
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.14);
      g.gain.setValueAtTime(0.08 * this.volumes.sfx, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (type === 'pop') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.08);
      g.gain.setValueAtTime(0.14 * this.volumes.sfx, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(g);
      osc.start(now);
      osc.stop(now + 0.12);
    }
  }

  dispose() {
    if (this.pianoInterval) clearInterval(this.pianoInterval);
    if (this.ctx) this.ctx.close().catch(() => {});
  }
}

const soundEngine = new CafeSoundEngine();

// ============================================================================
// 5. UTILITIES: ALIASES, PII CHECK, TRENDING SCORE, AVATARS & DEMO DATA
// ============================================================================
const NICK_ADJ = ['Velvet', 'Midnight', 'Amber', 'Misty', 'Crimson', 'Cozy', 'Neon', 'Spiced', 'Quiet', 'Dreamy', 'Golden', 'Starlit'];
const NICK_NOUN = ['Oolong', 'Matcha', 'Chai', 'Espresso', 'EarlGrey', 'Boba', 'Jasmine', 'Cinnamon', 'Mocha', 'Scone', 'Teacup', 'Lantern'];
const AVATAR_COLORS = ['#ff3d9a', '#ffb347', '#a78bfa', '#38bdf8', '#34d399', '#fb7185', '#f97316', '#e879f9'];

function generateNickname() {
  const a = NICK_ADJ[Math.floor(Math.random() * NICK_ADJ.length)];
  const n = NICK_NOUN[Math.floor(Math.random() * NICK_NOUN.length)];
  const num = Math.floor(10 + Math.random() * 89);
  return `${a} ${n} ${num}`;
}

function getThreadAlias(postId, userId, postAuthorId) {
  if (userId === postAuthorId) return 'Original Poster (OP)';
  const str = `${postId}:${userId}`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = ((hash << 5) - hash) + str.charCodeAt(i);
  hash = Math.abs(hash);
  return `${NICK_ADJ[hash % NICK_ADJ.length]} ${NICK_NOUN[(hash >> 3) % NICK_NOUN.length]} ${(hash % 89) + 10}`;
}

function detectSafetyWarnings(text) {
  const warnings = [];
  if (/\b[\w.-]+@[\w.-]+\.\w{2,}\b/.test(text)) warnings.push('Email address detected');
  if (/(\+?\d{1,3}[\s-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(text)) warnings.push('Phone number detected');
  if (/(^|\s)@[a-zA-Z0-9_]{3,}/.test(text)) warnings.push('Social media @handle detected');
  if (/\b(kill yourself|doxx|home address)\b/i.test(text)) warnings.push('Potentially harmful or doxxing language');
  return warnings;
}

function computeTrendingScore(post, now) {
  const totalReactions = Object.values(post.reactions || {}).reduce((a, b) => a + (b || 0), 0);
  const totalComments = (post.comments || []).length;
  const totalVotes = post.poll ? Object.values(post.poll.votes || {}).length : 0;
  const ageHours = Math.max(0.1, (now - post.createdAt) / 3600000);
  return ((totalReactions * 2) + (totalComments * 3) + (totalVotes * 1.5)) / Math.pow(ageHours + 2, 1.2);
}

function formatRemaining(expiresAt, now) {
  const diff = Math.max(0, expiresAt - now);
  if (diff <= 0) return 'Expired';
  const hrs = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  if (hrs > 0) return `${hrs}h ${mins}m left`;
  if (mins > 0) return `${mins}m ${secs}s left`;
  return `${secs}s left`;
}

function createDemoStarterPosts() {
  const now = Date.now();
  const h = 3600000;
  return [
    {
      id: 'demo-1',
      seedVersion: 3,
      isDemoSample: true,
      authorId: 'demo-user-1',
      authorName: 'Velvet Oolong 42',
      authorColor: '#ff3d9a',
      authorDrink: 'Pakistani Chai',
      category: 'Confessions',
      roomId: 'midnight',
      mood: 'reflective',
      text: 'I told my best friend I was thrilled when she got engaged. The truth is, I had feelings for her fiancé before they met. I never acted on it, but I still avoid being alone with him. She thinks I am just busy.',
      stickerId: 'sd1',
      createdAt: now - 1.5 * h,
      expiresAt: now + 22.5 * h,
      lifetimeHours: 24,
      reactions: { spill: 14, love: 21, wholesome: 18, cry: 7 },
      userReactions: {},
      comments: [
        {
          id: 'c-1', authorId: 'demo-user-2', text: 'That sounds painful to carry on your own. Does your friend have any idea?',
          createdAt: now - 1.1 * h, parentId: null, reactions: { love: 5 }, stickerId: 'ro2'
        },
        {
          id: 'c-2', authorId: 'demo-user-1', text: 'No. I love her too much to risk our friendship, but pretending everything is fine is exhausting.',
          createdAt: now - 0.8 * h, parentId: 'c-1', reactions: { hug: 8 }
        }
      ]
    },
    {
      id: 'demo-2',
      seedVersion: 3,
      isDemoSample: true,
      authorId: 'demo-user-3',
      authorName: 'Spiced Chai 88',
      authorColor: '#ffb347',
      authorDrink: 'Matcha',
      category: 'Workplace experiences',
      roomId: 'workplace',
      mood: 'chaotic',
      text: 'I took credit for a coworker\'s idea in a meeting. My manager praised me and offered me a promotion. I stayed quiet. Every time my coworker congratulates me, I feel worse.',
      stickerId: 'sa3',
      createdAt: now - 3.2 * h,
      expiresAt: now + 8.8 * h,
      lifetimeHours: 12,
      reactions: { shock: 34, listen: 19, drama: 11, spill: 9 },
      userReactions: {},
      poll: {
        type: 'Who Is Wrong?',
        question: 'Should I admit the idea was not mine?',
        options: ['Tell my manager', 'Speak to my coworker first', 'Stay quiet'],
        showBeforeVote: false,
        votes: { 'demo-v1': 0, 'demo-v2': 0, 'demo-v3': 2, 'demo-v4': 1 }
      },
      comments: [
        {
          id: 'c-3', authorId: 'demo-user-4', text: 'You can still make it right. Your coworker deserves the credit.',
          createdAt: now - 2.4 * h, parentId: null, reactions: { laugh: 12 }
        }
      ]
    },
    {
      id: 'demo-3',
      seedVersion: 3,
      isDemoSample: true,
      authorId: 'demo-user-5',
      authorName: 'Neon Boba 19',
      authorColor: '#38bdf8',
      authorDrink: 'Bubble Tea',
      category: 'Unpopular opinions',
      roomId: 'unpopular',
      mood: 'dramatic',
      text: 'I secretly feel relieved when my closest friends cancel plans. I have been pretending to enjoy a friendship that stopped feeling genuine years ago, because I am scared of being alone.',
      stickerId: 'tc1',
      createdAt: now - 5.2 * h,
      expiresAt: now + 0.45 * h, // Ending soon!
      lifetimeHours: 6,
      reactions: { hot: 16, love: 25, listen: 8 },
      userReactions: {},
      poll: {
        type: 'Agree or Disagree',
        question: 'Is it wrong to let an old friendship fade?',
        options: ['Not if you are honest', 'Have a conversation first', 'Try to repair it'],
        showBeforeVote: true,
        votes: { 'demo-v1': 0, 'demo-v2': 0, 'demo-v3': 0, 'demo-v4': 1 }
      },
      comments: []
    },
    {
      id: 'demo-4',
      seedVersion: 3,
      isDemoSample: true,
      authorId: 'demo-user-6',
      authorName: 'Golden Jasmine 73',
      authorColor: '#34d399',
      authorDrink: 'Green Tea',
      category: 'University stories',
      roomId: 'university',
      mood: 'wholesome',
      text: 'My family thinks I am graduating this year. I failed two exams and have been hiding it for months. Every Sunday they ask how my final semester is going, and I lie because I cannot bear to disappoint them.',
      stickerId: 'ce5',
      createdAt: now - 2.0 * h,
      expiresAt: now + 22.0 * h,
      lifetimeHours: 24,
      reactions: { wholesome: 29, love: 17, cry: 5 },
      userReactions: {},
      comments: []
    },
    {
      id: 'demo-5',
      seedVersion: 3,
      isDemoSample: true,
      authorId: 'demo-user-7',
      authorName: 'Crimson Mocha 61',
      authorColor: '#e879f9',
      authorDrink: 'Iced Coffee',
      category: 'Relationship experiences',
      roomId: 'relationship',
      mood: 'spilling',
      text: 'My partner still believes I deleted my dating apps when we became exclusive. I kept one for months just to see who would match with me. I never met anyone, but I know I was looking for validation behind their back. I hate that I still haven\'t told them.',
      stickerId: 'dr1',
      createdAt: now - 0.6 * h,
      expiresAt: now + 11.4 * h,
      lifetimeHours: 12,
      reactions: { shock: 22, spill: 15, listen: 9, drama: 6 },
      userReactions: {},
      comments: []
    }
  ];
}

// ============================================================================
// 6. ABSTRACT SVG AVATAR & ORIGINAL ANIMATED STICKER RENDERER
// ============================================================================
function AbstractAvatar({ seed = 'tea', color = '#ff3d9a', size = 36 }) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = ((hash << 5) - hash) + seed.charCodeAt(i);
  const h = Math.abs(hash);
  const cx1 = 12 + (h % 14);
  const cy1 = 12 + ((h >> 3) % 14);
  const cx2 = 16 + ((h >> 5) % 14);
  const cy2 = 16 + ((h >> 7) % 14);
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className="rounded-full shrink-0 border border-white/20 shadow-inner">
      <rect width="40" height="40" fill="#1a1226" />
      <circle cx={cx1} cy={cy1} r="13" fill={color} opacity="0.75" />
      <circle cx={cx2} cy={cy2} r="9" fill="#ffb347" opacity="0.6" />
      <path d={`M 6 ${20 + (h % 10)} Q 20 ${8 + (h % 12)} 34 ${22 - (h % 8)}`} stroke="#ffffff" strokeWidth="2" fill="none" opacity="0.65" />
    </svg>
  );
}

function StickerDisplay({ stickerId, size = 56, className = '' }) {
  const s = STICKERS.find((x) => x.id === stickerId);
  if (!s) return null;

  const animClass = {
    bounce: 'stt-anim-bounce',
    spin: 'stt-anim-spin',
    wiggle: 'stt-anim-wiggle',
    float: 'stt-anim-float',
    pulse: 'stt-anim-pulse',
    shake: 'stt-anim-shake'
  }[s.anim] || 'stt-anim-float';

  const renderShape = () => {
    switch (s.shape) {
      case 'cup':
        return (
          <>
            <path d="M16 26 h24 v14 a10 10 0 0 1 -10 10 h-4 a10 10 0 0 1 -10 -10 z" fill={s.c1} stroke="#fff" strokeWidth="2" />
            <path d="M40 30 h5 a4 4 0 0 1 0 8 h-5" fill="none" stroke="#fff" strokeWidth="2.5" />
            <path d="M22 20 q2 -5 0 -9 M28 19 q2 -5 0 -9 M34 20 q2 -5 0 -9" stroke={s.c2} strokeWidth="2.2" fill="none" strokeLinecap="round" />
          </>
        );
      case 'boba':
        return (
          <>
            <path d="M18 20 h24 l-3 30 h-18 z" fill={s.c1} stroke="#fff" strokeWidth="2" />
            <rect x="27" y="8" width="6" height="16" rx="2" fill={s.c2} />
            <circle cx="24" cy="44" r="2.5" fill="#1e1326" />
            <circle cx="30" cy="45" r="2.5" fill="#1e1326" />
            <circle cx="35" cy="43" r="2.5" fill="#1e1326" />
          </>
        );
      case 'heart':
        return <path d="M30 48 C14 37 10 26 17 18 C22 13 28 16 30 21 C32 16 38 13 43 18 C50 26 46 37 30 48 Z" fill={s.c1} stroke={s.c2} strokeWidth="2.5" />;
      case 'star':
        return <polygon points="30,10 36,23 50,25 40,35 42,49 30,42 18,49 20,35 10,25 24,23" fill={s.c1} stroke={s.c2} strokeWidth="2" />;
      case 'bolt':
        return <polygon points="33,9 16,32 28,32 24,51 44,26 31,26" fill={s.c1} stroke={s.c2} strokeWidth="2" />;
      case 'eyes':
        return (
          <>
            <ellipse cx="21" cy="30" rx="8" ry="10" fill="#fff" stroke={s.c1} strokeWidth="2" />
            <ellipse cx="39" cy="30" rx="8" ry="10" fill="#fff" stroke={s.c1} strokeWidth="2" />
            <circle cx="23" cy="30" r="4" fill="#140c24" />
            <circle cx="41" cy="30" r="4" fill="#140c24" />
            <circle cx="24" cy="28" r="1.5" fill={s.c2} />
            <circle cx="42" cy="28" r="1.5" fill={s.c2} />
          </>
        );
      case 'cloud':
        return <path d="M18 42 h24 a9 9 0 0 0 1 -18 a12 12 0 0 0 -23 -3 a8 8 0 0 0 -2 21 z" fill={s.c1} stroke={s.c2} strokeWidth="2" />;
      case 'flame':
        return <path d="M30 10 C42 22 46 34 38 45 C34 50 26 50 22 45 C14 34 18 22 30 10 Z" fill={s.c1} stroke={s.c2} strokeWidth="2.5" />;
      case 'moon':
        return <path d="M36 14 A16 16 0 1 0 46 42 A13 13 0 1 1 36 14 Z" fill={s.c1} stroke={s.c2} strokeWidth="2" />;
      case 'leaf':
        return <path d="M15 44 C15 22 30 12 46 14 C46 32 36 46 15 44 Z M15 44 L38 22" fill={s.c1} stroke={s.c2} strokeWidth="2.5" />;
      case 'cat':
        return (
          <>
            <polygon points="16,24 18,12 26,20" fill={s.c1} />
            <polygon points="44,24 42,12 34,20" fill={s.c1} />
            <circle cx="30" cy="33" r="14" fill={s.c1} stroke={s.c2} strokeWidth="2" />
            <circle cx="25" cy="31" r="2" fill="#1a112b" />
            <circle cx="35" cy="31" r="2" fill="#1a112b" />
            <path d="M27 36 q3 3 6 0" stroke="#1a112b" strokeWidth="2" fill="none" />
          </>
        );
      default:
        return (
          <>
            <circle cx="30" cy="30" r="16" fill={s.c1} stroke={s.c2} strokeWidth="2.5" />
            <path d="M30 16 v28 M16 30 h28" stroke="#fff" strokeWidth="2" opacity="0.6" />
          </>
        );
    }
  };

  return (
    <div
      className={`inline-flex flex-col items-center justify-center select-none ${className}`}
      title={`${s.name} (${s.category})`}
    >
      <svg width={size} height={size} viewBox="0 0 60 60" className={animClass}>
        {renderShape()}
      </svg>
    </div>
  );
}

// ============================================================================
// 7. THREE.JS INTERACTIVE 3D CAFÉ + CINEMATIC OPENING + 3D CONFESSION WALL
// ============================================================================
const CAMERA_PRESETS = {
  overview: { pos: [0, 3.2, 7.6], target: [0, 2.1, -1.2] },
  wall: { pos: [0, 3.02, -0.25], target: [0, 3.08, -5.8] },
  booth: { pos: [2.1, 2.15, 4.6], target: [4.8, 1.35, 3.2] },
  trending: { pos: [0, 2.55, 3.8], target: [0, 1.15, 0.6] },
  polls: { pos: [-2.1, 2.25, 4.7], target: [-4.6, 1.35, 2.6] },
  counter: { pos: [1.8, 2.35, -0.8], target: [5.9, 1.85, -1.2] },
  lounge: { pos: [1.6, 2.35, -1.2], target: [5.2, 2.0, -4.2] }
};

// Procedural PBR CanvasTexture Generator (Diffuse + Bump + Roughness)
function createProceduralTextures(THREE, maxAnisotropy = 4, hd = true) {
  const makeCanvas = (w, h) => {
    const c = document.createElement('canvas');
    const scale = hd && w >= 512 ? 2 : 1;
    c.width = w * scale;
    c.height = h * scale;
    c.getContext('2d').scale(scale, scale);
    return c;
  };
  const configureTex = (canvas, isColor = true, rx = 1, ry = 1) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    if (isColor) tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = Math.min(hd ? 16 : 8, maxAnisotropy);
    return tex;
  };

  // 1. Aged Exposed Dark Brick Wall (Diffuse + Bump)
  const brickDiff = makeCanvas(512, 512);
  const bCtx = brickDiff.getContext('2d');
  const brickBump = makeCanvas(512, 512);
  const bbCtx = brickBump.getContext('2d');

  bCtx.fillStyle = '#1d161a';
  bCtx.fillRect(0, 0, 512, 512);
  bbCtx.fillStyle = '#202020';
  bbCtx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 4;
  const bw = 512 / cols;
  const bh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw / 2);
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + offset;
      const y = r * bh;
      const shade = 48 + Math.floor(Math.random() * 28);
      const red = shade + 18 + Math.floor(Math.random() * 14);
      const green = shade - 4;
      const blue = shade - 2;
      bCtx.fillStyle = `rgb(${red},${green},${blue})`;
      bCtx.fillRect(x + 4, y + 4, bw - 8, bh - 8);

      bbCtx.fillStyle = `rgb(${180 + Math.floor(Math.random() * 45)},${180 + Math.floor(Math.random() * 45)},${180 + Math.floor(Math.random() * 45)})`;
      bbCtx.fillRect(x + 4, y + 4, bw - 8, bh - 8);

      // Subtle brick grain
      for (let g = 0; g < 140; g++) {
        bCtx.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.14)' : 'rgba(255,220,190,0.06)';
        bCtx.fillRect(x + 6 + Math.random() * (bw - 14), y + 6 + Math.random() * (bh - 14), .4 + Math.random()*2, .4 + Math.random()*1.5);
      }
    }
  }

  // 2. Dark Walnut Wood Planks (Diffuse + Bump + Roughness)
  const woodDiff = makeCanvas(512, 512);
  const wCtx = woodDiff.getContext('2d');
  const woodBump = makeCanvas(512, 512);
  const wbCtx = woodBump.getContext('2d');
  wCtx.fillStyle = '#3b2419';
  wCtx.fillRect(0, 0, 512, 512);
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 512, 512);

  const planks = 6;
  const ph = 512 / planks;
  for (let p = 0; p < planks; p++) {
    const py = p * ph;
    const tone = 44 + Math.floor(Math.random() * 18);
    wCtx.fillStyle = `rgb(${tone + 24},${tone + 4},${tone - 8})`;
    wCtx.fillRect(0, py + 2, 512, ph - 3);
    // Grain streaks
    for (let s = 0; s < 45; s++) {
      wCtx.strokeStyle = Math.random() > 0.5 ? 'rgba(22,10,5,0.13)' : 'rgba(120,76,45,0.08)';
      wCtx.lineWidth = .55 + Math.random() * 1.1;
      wCtx.beginPath();
      const gy = py + 3 + Math.random() * (ph - 6);
      wCtx.moveTo(0, gy);
      wCtx.bezierCurveTo(170, gy + (Math.random() - 0.5) * 6, 340, gy + (Math.random() - 0.5) * 6, 512, gy);
      wCtx.stroke();
    }
    // Plank seam
    wCtx.fillStyle = '#140b07';
    wCtx.fillRect(0, py, 512, 2);
    wbCtx.fillStyle = '#181818';
    wbCtx.fillRect(0, py, 512, 3);
  }

  // 3. Natural Speckled Corkboard (Diffuse + Bump)
  const corkDiff = makeCanvas(512, 512);
  const cCtx = corkDiff.getContext('2d');
  const corkBump = makeCanvas(512, 512);
  const cbCtx = corkBump.getContext('2d');
  cCtx.fillStyle = '#8e6543';
  cCtx.fillRect(0, 0, 512, 512);
  cbCtx.fillStyle = '#888888';
  cbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 15000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const sz = .45 + Math.random() * 2.4;
    const v = Math.random();
    cCtx.fillStyle = v > 0.65 ? '#a87d56' : v > 0.3 ? '#755033' : '#573a24';
    cCtx.fillRect(x, y, sz, sz * 0.8);
    const bVal = Math.floor(90 + v * 120);
    cbCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    cbCtx.fillRect(x, y, sz, sz * 0.8);
  }
  // Soft warm vignette around corkboard edges
  const cGrad = cCtx.createRadialGradient(256, 256, 120, 256, 256, 350);
  cGrad.addColorStop(0, 'rgba(0,0,0,0)');
  cGrad.addColorStop(1, 'rgba(25,12,5,0.35)');
  cCtx.fillStyle = cGrad;
  cCtx.fillRect(0, 0, 512, 512);

  // 4. Veined Dark Marble Countertop
  const marbleDiff = makeCanvas(512, 512);
  const mCtx = marbleDiff.getContext('2d');
  mCtx.fillStyle = '#1f2229';
  mCtx.fillRect(0, 0, 512, 512);
  for (let v = 0; v < 18; v++) {
    mCtx.strokeStyle = v % 3 === 0 ? 'rgba(220,195,155,0.22)' : 'rgba(255,255,255,0.12)';
    mCtx.lineWidth = 0.8 + Math.random() * 2.2;
    mCtx.beginPath();
    let vx = Math.random() * 512;
    let vy = 0;
    mCtx.moveTo(vx, vy);
    for (let step = 0; step < 8; step++) {
      vx += (Math.random() - 0.5) * 90;
      vy += 64;
      mCtx.lineTo(vx, vy);
    }
    mCtx.stroke();
  }

  // 5. Woven Velvet / Rug Pattern
  const rugDiff = makeCanvas(512, 512);
  const rCtx = rugDiff.getContext('2d');
  rCtx.fillStyle = '#3c1829';
  rCtx.fillRect(0, 0, 512, 512);
  rCtx.strokeStyle = '#c49052';
  rCtx.lineWidth = 10;
  rCtx.strokeRect(24, 24, 464, 464);
  rCtx.strokeStyle = 'rgba(255,179,71,0.35)';
  rCtx.lineWidth = 3;
  rCtx.strokeRect(48, 48, 416, 416);
  for (let i = 0; i < 1600; i++) {
    rCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    rCtx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
  }

  // 6. Soft Radial Glow Sprite (for Steam & Bokeh)
  const glowCanvas = makeCanvas(128, 128);
  const gCtx = glowCanvas.getContext('2d');
  const gGrad = gCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gGrad.addColorStop(0, 'rgba(255,255,255,0.9)');
  gGrad.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  gGrad.addColorStop(1, 'rgba(255,255,255,0)');
  gCtx.fillStyle = gGrad;
  gCtx.fillRect(0, 0, 128, 128);
  const glowTex = new THREE.CanvasTexture(glowCanvas);

  return {
    brickMap: configureTex(brickDiff, true, 3, 2),
    brickBump: configureTex(brickBump, false, 3, 2),
    woodMap: configureTex(woodDiff, true, 4, 4),
    woodBump: configureTex(woodBump, false, 4, 4),
    corkMap: configureTex(corkDiff, true, 2, 1),
    corkBump: configureTex(corkBump, false, 2, 1),
    marbleMap: configureTex(marbleDiff, true, 2, 1),
    rugMap: configureTex(rugDiff, true, 1, 1),
    glowTex
  };
}

// Mobile input uses independent pointer IDs for movement and camera look.
// No global touch interception: navigation and native scrolling in overlays remain available.
function TouchMovePad({ vectorRef }) {
  const padRef = useRef(null);
  const knobRef = useRef(null);
  const pointerId = useRef(null);
  const center = useRef({ x: 0, y: 0 });
  const reset = () => {
    const id = pointerId.current;
    pointerId.current = null;
    vectorRef.current.x = 0;
    vectorRef.current.y = 0;
    if (knobRef.current) knobRef.current.style.transform = 'translate3d(0,0,0)';
    if (id !== null && padRef.current?.hasPointerCapture?.(id)) {
      try { padRef.current.releasePointerCapture(id); } catch {}
    }
  };
  const update = (e) => {
    const dx = e.clientX - center.current.x, dy = e.clientY - center.current.y;
    const distance = Math.hypot(dx, dy), radius = 37;
    const magnitude = Math.min(1, distance / radius);
    // A small dead zone avoids involuntary drift from tiny thumb motions.
    const strength = magnitude <= .12 ? 0 : (magnitude - .12) / .88;
    const unitX = distance > 0 ? dx / distance : 0;
    const unitY = distance > 0 ? dy / distance : 0;
    vectorRef.current.x = unitX * strength;
    vectorRef.current.y = unitY * strength;
    if (knobRef.current) knobRef.current.style.transform =
      `translate3d(${unitX * Math.min(distance, radius)}px,${unitY * Math.min(distance, radius)}px,0)`;
  };
  useEffect(() => {
    const move = e => {
      if (e.pointerId !== pointerId.current) return;
      if (e.cancelable) e.preventDefault();
      update(e);
    };
    const end = e => { if (e.pointerId === pointerId.current) reset(); };
    const hidden = () => { if (document.hidden) reset(); };
    // Capture phase + pointer capture keeps control even when a thumb leaves the pad.
    window.addEventListener('pointermove', move, {capture:true, passive:false});
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', hidden);
      reset();
    };
  }, []);
  return (
    <div className="stt-touch-controls" data-testid="mobile-roam-controls">
      <div ref={padRef} className="stt-joystick" role="group" aria-label="Movement joystick"
        onPointerDown={e => {
          if (pointerId.current !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
          e.preventDefault(); e.stopPropagation();
          pointerId.current = e.pointerId;
          const rect = e.currentTarget.getBoundingClientRect();
          center.current = { x: rect.left + rect.width/2, y: rect.top + rect.height/2 };
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          update(e);
        }}
        onLostPointerCapture={e => { if (e.pointerId === pointerId.current) reset(); }}
        onContextMenu={e => e.preventDefault()}>
        <span className="stt-joystick-mark stt-joystick-up">▲</span>
        <span className="stt-joystick-mark stt-joystick-left">◀</span>
        <span className="stt-joystick-mark stt-joystick-right">▶</span>
        <span className="stt-joystick-mark stt-joystick-down">▼</span>
        <span className="stt-joystick-center"><span ref={knobRef} className="stt-joystick-knob" /></span>
      </div>
      <span className="stt-joystick-label">MOVE</span>
      <div className="stt-look-hint" aria-hidden="true">Drag screen<br/>to look around</div>
    </div>
  );
}

function Cafe3DCanvas({
  themeKey,
  showIntro,
  onIntroComplete,
  onOpenComposer,
  activeStation,
  onSelectStation,
  posts,
  onSelectNote,
  selectedNoteId,
  drinkConfig,
  drinkPourTrigger,
  paused,
  reducedMotion,
  overlayOpen, freeExplore
}) {
  const mountRef = useRef(null);
  const [webglError, setWebglError] = useState(false);
  const threeReady = true; // Three.js is bundled; no external runtime script.
  const [introPhase, setIntroPhase] = useState(0); // 0: dark/cup, 1: pour/notes, 2: title+CTA
  const [hoveredStation, setHoveredStation] = useState(null);
  const [hoveredNoteId, setHoveredNoteId] = useState(null);
  const [fontsLoaded, setFontsLoaded] = useState(false);

  const stateRef = useRef({
    themeKey, showIntro, activeStation, posts, selectedNoteId, drinkConfig, paused, reducedMotion, overlayOpen, hoveredNoteId, freeExplore
  });
  stateRef.current = {
    themeKey, showIntro, activeStation, posts, selectedNoteId, drinkConfig, paused, reducedMotion, overlayOpen, hoveredNoteId, freeExplore
  };

  const sceneRefs = useRef({});
  const moveKeys = useRef(new Set());
  const touchMove = useRef({x:0,y:0});
  const setMoveKey = (key, down) => down ? moveKeys.current.add(key) : moveKeys.current.delete(key);
  const callbacks = useRef({ onSelectNote, onSelectStation });
  callbacks.current = { onSelectNote, onSelectStation };
  const wallSignature = JSON.stringify(posts.slice(0, 12).map(p => [
    p.id, p.text, p.category, p.authorName, p.expiresAt, p.reactions, p.comments?.length
  ]));

  // Ensure custom fonts are ready before rendering crisp 1024x1280 note textures
  useEffect(() => {
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => setFontsLoaded(true));
    } else {
      setFontsLoaded(true);
    }
  }, []);

  // Intro choreography timer
  useEffect(() => {
    if (!showIntro) return;
    if (reducedMotion) { setIntroPhase(2); return; }
    setIntroPhase(0);
    const t1 = setTimeout(() => setIntroPhase(1), 1700);
    const t2 = setTimeout(() => setIntroPhase(2), 3900);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [showIntro, reducedMotion]);

  // Trigger tea counter pour animation
  useEffect(() => {
    if (drinkPourTrigger > 0 && sceneRefs.current) {
      sceneRefs.current.pourAnim = 1.0;
    }
  }, [drinkPourTrigger]);

  // Main Three.js setup
  useEffect(() => {
    if (!threeReady || !mountRef.current || webglError) return;
    const container = mountRef.current;

    const mobile = window.matchMedia('(pointer: coarse)').matches || container.clientWidth < 768;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !mobile, alpha: false, powerPreference: 'high-performance' });
    } catch (e) {
      setWebglError(true);
      return;
    }

    // Render desktop at supersampled HD resolution, with a pixel budget for 4K displays.
    const getDpr = (w, h) => Math.min(
      Math.max(window.devicePixelRatio || 1, mobile ? 1 : 1.75),
      mobile ? 1.35 : 2.25,
      Math.sqrt((mobile ? 1250000 : 6800000) / Math.max(1,w*h))
    );
    const dpr = getDpr(container.clientWidth || innerWidth, container.clientHeight || innerHeight);
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.overscrollBehavior = 'none';
    renderer.domElement.style.userSelect = 'none';
    renderer.domElement.style.webkitUserSelect = 'none';
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D café. Use the joystick to move and swipe the scene to look around. Desktop: WASD, scroll, or movement buttons.');
    renderer.domElement.setAttribute('role', 'img');
    renderer.domElement.tabIndex = 0;
    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputEncoding = THREE.sRGBEncoding;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const textures = createProceduralTextures(THREE, renderer.capabilities.getMaxAnisotropy(), !mobile);

    const scene = new THREE.Scene();
    const initialTheme = THEMES[stateRef.current.themeKey] || THEMES.midnight;
    scene.background = new THREE.Color(initialTheme.three.bg);
    scene.fog = new THREE.FogExp2(initialTheme.three.fog, 0.018);

    const camera = new THREE.PerspectiveCamera(
      50,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      80
    );
    camera.position.set(0, 2.3, 4.2);

    // ------------------------------------------------------------------
    // PHYSICALLY BASED LIGHTING HIERARCHY
    // ------------------------------------------------------------------
    const hemiLight = new THREE.HemisphereLight(0x6b5b95, 0x1a1016, 0.65);
    scene.add(hemiLight);

    const ambientLight = new THREE.AmbientLight(initialTheme.three.ambient, 0.35);
    scene.add(ambientLight);

    // Main Warm Overhead SpotLight (Trending Table + Hero Cup)
    const centerSpot = new THREE.SpotLight(0xffcf87, 2.4, 22, Math.PI / 3.2, 0.55, 1.3);
    centerSpot.position.set(0, 5.8, 0.8);
    centerSpot.target.position.set(0, 1.0, 0.6);
    centerSpot.castShadow = true;
    centerSpot.shadow.mapSize.width = mobile ? 512 : 2048;
    centerSpot.shadow.mapSize.height = mobile ? 512 : 2048;
    centerSpot.shadow.bias = -0.0005;
    scene.add(centerSpot);
    scene.add(centerSpot.target);

    // Dedicated Warm Gallery Picture-Lights for Confession Wall (flattering, NO neon wash!)
    const galleryLightL = new THREE.SpotLight(0xffe6bd, 2.1, 12, Math.PI / 2.4, 0.65, 1.0);
    galleryLightL.position.set(-1.8, 5.45, -4.55);
    galleryLightL.target.position.set(-1.5, 3.0, -5.75);
    galleryLightL.castShadow = !mobile;
    galleryLightL.shadow.mapSize.width = 1024;
    galleryLightL.shadow.mapSize.height = 1024;
    scene.add(galleryLightL);
    scene.add(galleryLightL.target);

    const galleryLightR = new THREE.SpotLight(0xffe6bd, 2.1, 12, Math.PI / 2.4, 0.65, 1.0);
    galleryLightR.position.set(1.8, 5.45, -4.55);
    galleryLightR.target.position.set(1.5, 3.0, -5.75);
    scene.add(galleryLightR);
    scene.add(galleryLightR.target);

    // Subtle Accent Neon Bounce Lights (kept away from Confession Wall paper)
    const neonLight1 = new THREE.PointLight(initialTheme.three.neon1, 1.2, 11);
    neonLight1.position.set(-5.8, 3.6, 1.8);
    scene.add(neonLight1);

    const neonLight2 = new THREE.PointLight(initialTheme.three.neon2, 1.3, 12);
    neonLight2.position.set(5.2, 3.5, -1.2);
    scene.add(neonLight2);

    // ------------------------------------------------------------------
    // REALISTIC PBR MATERIALS
    // ------------------------------------------------------------------
    const floorMat = new THREE.MeshStandardMaterial({
      map: textures.woodMap, bumpMap: textures.woodBump, bumpScale: 0.025,
      color: 0xc2a490, roughness: 0.48, metalness: 0.08
    });
    const brickMat = new THREE.MeshStandardMaterial({
      map: textures.brickMap, bumpMap: textures.brickBump, bumpScale: 0.05,
      color: 0xd8c6be, roughness: 0.88, metalness: 0.04
    });
    const woodMat = new THREE.MeshStandardMaterial({
      map: textures.woodMap, bumpMap: textures.woodBump, bumpScale: 0.02,
      color: 0xa6826c, roughness: 0.52, metalness: 0.08
    });
    const darkWalnutMat = new THREE.MeshStandardMaterial({
      map: textures.woodMap, bumpMap: textures.woodBump, bumpScale: 0.015,
      color: 0x5c3c2a, roughness: 0.42, metalness: 0.1
    });
    const corkMat = new THREE.MeshStandardMaterial({
      map: textures.corkMap, bumpMap: textures.corkBump, bumpScale: 0.035,
      roughness: 0.92, metalness: 0.02
    });
    const marbleMat = new THREE.MeshStandardMaterial({
      map: textures.marbleMap, roughness: 0.22, metalness: 0.18
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a853, roughness: 0.28, metalness: 0.85
    });
    const velvetMat = new THREE.MeshStandardMaterial({
      color: 0x521830, roughness: 0.88, metalness: 0.04
    });
    const porcelainMat = new THREE.MeshStandardMaterial({
      color: 0xfaf4ec, roughness: 0.16, metalness: 0.08
    });
    const neonMat1 = new THREE.MeshBasicMaterial({ color: initialTheme.three.neon1 });
    const neonMat2 = new THREE.MeshBasicMaterial({ color: initialTheme.three.neon2 });

    // ------------------------------------------------------------------
    // ARCHITECTURAL ROOM SHELL (Floor, Rug, Wainscoting, Brick, Beams)
    // ------------------------------------------------------------------
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 4.4),
      new THREE.MeshStandardMaterial({ map: textures.rugMap, roughness: 0.95 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.012, 0.6);
    rug.receiveShadow = true;
    scene.add(rug);

    // Exposed Brick Walls (Back, Left, Right)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(15.2, 6.4, 0.35), brickMat);
    backWall.position.set(0, 3.2, -6.0);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.4, 15.2), brickMat);
    leftWall.position.set(-7.0, 3.2, 0.8);
    leftWall.receiveShadow = true;
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.4, 15.2), brickMat);
    rightWall.position.set(7.0, 3.2, 0.8);
    rightWall.receiveShadow = true;
    scene.add(rightWall);

    // Lower Dark Walnut Wainscoting Trim around room
    const wainBack = new THREE.Mesh(new THREE.BoxGeometry(14.8, 1.05, 0.08), darkWalnutMat);
    wainBack.position.set(0, 0.525, -5.8);
    scene.add(wainBack);
    const wainRail = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.09, 0.14), darkWalnutMat);
    wainRail.position.set(0, 1.06, -5.78);
    scene.add(wainRail);

    // Dark Ceiling + Exposed Wood Ceiling Beams
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16),
      new THREE.MeshStandardMaterial({ color: 0x161018, roughness: 0.95 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 6.2;
    scene.add(ceiling);

    [-4.2, -1.2, 1.8, 4.8].forEach((bz) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.28, 0.24), darkWalnutMat);
      beam.position.set(0, 6.05, bz);
      scene.add(beam);
    });

    // Helper: clickable station registration
    const stationMeshes = [];
    const registerStation = (mesh, stationId, label) => {
      mesh.userData = { stationId, label };
      stationMeshes.push(mesh);
    };

    // ------------------------------------------------------------------
    // LEFT WALL: MULTI-PANE RAINY INDUSTRIAL CAFÉ WINDOWS + NIGHT CITYSCAPE
    // ------------------------------------------------------------------
    const windowGroup = new THREE.Group();
    windowGroup.position.set(-6.55, 3.1, -0.6); // Keep the entire exterior layer in front of the solid wall.
    windowGroup.rotation.y = Math.PI / 2;

    // Layered city facade: lit windows, atmospheric perspective, wet glass.
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 1024; skyCanvas.height = 640;
    const skyCtx = skyCanvas.getContext('2d');
    const skyGradient = skyCtx.createLinearGradient(0, 0, 0, 640);
    skyGradient.addColorStop(0, '#111827'); skyGradient.addColorStop(.58, '#31425d'); skyGradient.addColorStop(1, '#09101d');
    skyCtx.fillStyle = skyGradient; skyCtx.fillRect(0, 0, 1024, 640);
    for (let layer = 0; layer < 2; layer++) {
      let x = -20;
      while (x < 1040) {
        const w = 55 + Math.random() * 105;
        const h = 100 + Math.random() * (layer ? 305 : 380);
        const y = 640 - h;
        skyCtx.fillStyle = layer ? '#111722' : '#263245';
        skyCtx.fillRect(x, y, w, h);
        skyCtx.fillStyle = layer ? '#202b36' : '#354459';
        skyCtx.fillRect(x, y, w, 5);
        for (let wy = y + 20; wy < 624; wy += 19) {
          for (let wx = x + 12; wx < x + w - 8; wx += 18) {
            skyCtx.fillStyle = Math.random() < .32
              ? (Math.random() < .65 ? 'rgba(255,195,118,.70)' : 'rgba(124,180,215,.48)')
              : 'rgba(5,12,22,.55)';
            skyCtx.fillRect(wx, wy, 8, 11);
          }
        }
        x += w + 5;
      }
    }
    const cityTexture = new THREE.CanvasTexture(skyCanvas);
    cityTexture.encoding = THREE.sRGBEncoding;
    const cityMaterial = new THREE.MeshBasicMaterial({ map: cityTexture });
    const city = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.6), cityMaterial);
    city.position.z = -0.15; windowGroup.add(city);
    const glassPane = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 3.6),
      new THREE.MeshPhysicalMaterial({color: 0x9ab8cd, transparent: true, opacity: .14,
        roughness: .12, metalness: .15, depthWrite: false})
    );
    glassPane.position.z = .025;
    windowGroup.add(glassPane);
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(5.95, .18, .42), darkWalnutMat);
    ledge.position.set(0, -1.87, .12); windowGroup.add(ledge);

    // Industrial dark-iron mullions (frame & grid bars)
    const mullionMat = new THREE.MeshStandardMaterial({ color: 0x1a171c, roughness: 0.5, metalness: 0.7 });
    [-2.8, -0.95, 0.95, 2.8].forEach((mx) => {
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.7, 0.14), mullionMat);
      vBar.position.set(mx, 0, 0.04);
      windowGroup.add(vBar);
    });
    [-1.8, 0, 1.8].forEach((my) => {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.1, 0.14), mullionMat);
      hBar.position.set(0, my, 0.04);
      windowGroup.add(hBar);
    });
    scene.add(windowGroup);

    // ------------------------------------------------------------------
    // BACK WALL CENTER: FRAMED 3D CONFESSION WALL (GENEROUS 4x3 PORTRAIT GRID)
    // Position: [0, 3.05, -5.8], Size: 6.2 x 4.45
    // ------------------------------------------------------------------
    const wallGroup = new THREE.Group();
    wallGroup.position.set(0, 3.05, -5.8);

    const corkBoard = new THREE.Mesh(new THREE.BoxGeometry(5.95, 4.35, 0.08), corkMat);
    corkBoard.receiveShadow = true;
    wallGroup.add(corkBoard);
    registerStation(corkBoard, 'wall', 'Confession Wall');

    // Thick Beveled Dark Walnut Wooden Frame (Top, Bottom, Left, Right)
    const fTop = new THREE.Mesh(new THREE.BoxGeometry(6.35, 0.22, 0.18), darkWalnutMat);
    fTop.position.set(0, 2.26, 0.04);
    fTop.castShadow = true;
    wallGroup.add(fTop);

    const fBot = new THREE.Mesh(new THREE.BoxGeometry(6.35, 0.22, 0.18), darkWalnutMat);
    fBot.position.set(0, -2.26, 0.04);
    wallGroup.add(fBot);

    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.74, 0.18), darkWalnutMat);
    fLeft.position.set(-3.06, 0, 0.04);
    wallGroup.add(fLeft);

    const fRight = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.74, 0.18), darkWalnutMat);
    fRight.position.set(3.06, 0, 0.04);
    wallGroup.add(fRight);

    // Two Warm Brass Gallery Picture-Lights Mounted Above the Frame
    [-1.7, 1.7].forEach((gx) => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 8), brassMat);
      arm.rotation.x = Math.PI / 2;
      arm.position.set(gx, 2.52, 0.25);
      wallGroup.add(arm);
      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.65, 12), brassMat);
      hood.rotation.z = Math.PI / 2;
      hood.position.set(gx, 2.5, 0.5);
      wallGroup.add(hood);
      const glow = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.03, 0.05),
        new THREE.MeshBasicMaterial({ color: 0xfff0cc })
      );
      glow.position.set(gx, 2.45, 0.5);
      wallGroup.add(glow);
    });

    // Draped String of Tiny Warm-White Fairy Light Bulbs Along Top of Frame
    const fairyBulbMat = new THREE.MeshBasicMaterial({ color: 0xffe8b0 });
    for (let f = 0; f <= 16; f++) {
      const t = f / 16;
      const fx = -2.88 + t * 5.76;
      const fy = 2.13 - Math.abs(Math.sin(t * Math.PI * 3)) * 0.12;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), fairyBulbMat);
      bulb.position.set(fx, fy, 0.14);
      wallGroup.add(bulb);
    }

    // Glowing Bent-Tube Neon Accent Sign above Confession Wall
    const neonBar1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.055, 0.055), neonMat1);
    neonBar1.position.set(0, 2.92, 0.08);
    wallGroup.add(neonBar1);
    const neonBar2 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.038, 0.038), neonMat2);
    neonBar2.position.set(0, 2.76, 0.08);
    wallGroup.add(neonBar2);

    scene.add(wallGroup);

    // Groups holding the 12 interactive 3D confession notes, static anti-flicker hitboxes, and pins
    const notesGroup = new THREE.Group();
    const hitboxesGroup = new THREE.Group();
    const pinsGroup = new THREE.Group();
    scene.add(notesGroup);
    scene.add(hitboxesGroup);
    scene.add(pinsGroup);

    // ------------------------------------------------------------------
    // CENTER: TRENDING TABLE + HERO PORCELAIN TEACUP (FOR INTRO & TRENDING)
    // ------------------------------------------------------------------
    const trendingGroup = new THREE.Group();
    const centerTableTop = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.12, 32), woodMat);
    centerTableTop.position.set(0, 1.02, 0.6);
    centerTableTop.castShadow = true;
    centerTableTop.receiveShadow = true;
    trendingGroup.add(centerTableTop);
    const centerLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.42, 1.0, 16), brassMat);
    centerLeg.position.set(0, 0.5, 0.6);
    centerLeg.castShadow = true;
    trendingGroup.add(centerLeg);
    registerStation(centerTableTop, 'trending', 'Trending Table');

    // Hero Porcelain Teacup on Saucer
    const heroCupGroup = new THREE.Group();
    heroCupGroup.position.set(0, 1.09, 0.6);
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.24, 0.04, 24), porcelainMat);
    saucer.castShadow = true;
    heroCupGroup.add(saucer);
    const heroCup = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.18, 0.32, 24, 1, true), porcelainMat);
    heroCup.position.y = 0.18;
    heroCup.castShadow = true;
    heroCupGroup.add(heroCup);
    const cupBottom = new THREE.Mesh(new THREE.CircleGeometry(0.18, 24), porcelainMat);
    cupBottom.rotation.x = -Math.PI / 2;
    cupBottom.position.y = 0.03;
    heroCupGroup.add(cupBottom);
    const cupHandle = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 10, 20, Math.PI), porcelainMat);
    cupHandle.position.set(0.24, 0.18, 0);
    cupHandle.rotation.z = -Math.PI / 2;
    heroCupGroup.add(cupHandle);
    const goldRim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.012, 8, 28), brassMat);
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = 0.34;
    heroCupGroup.add(goldRim);

    const heroLiquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.18, 0.02, 24),
      new THREE.MeshStandardMaterial({ color: 0xb85d19, roughness: 0.12, metalness: 0.15 })
    );
    heroLiquid.position.y = 0.08;
    heroCupGroup.add(heroLiquid);

    const pourCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0.6, 1.28, 0),
      new THREE.Vector3(0.14, 1.0, 0),
      new THREE.Vector3(0, 0.2, 0)
    );
    const pourStream = new THREE.Mesh(
      new THREE.TubeGeometry(pourCurve, 20, 0.024, 8, false),
      new THREE.MeshBasicMaterial({ color: 0xd97724, transparent: true, opacity: 0.85 })
    );
    heroCupGroup.add(pourStream);
    trendingGroup.add(heroCupGroup);

    // Surrounding steaming ceramic mugs
    [[-0.78, -0.35], [0.78, -0.3], [-0.45, 0.72], [0.6, 0.65]].forEach(([mx, mz]) => {
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.22, 16), porcelainMat);
      mug.position.set(mx, 1.19, 0.6 + mz);
      mug.castShadow = true;
      trendingGroup.add(mug);
    });
    scene.add(trendingGroup);

    // ------------------------------------------------------------------
    // RIGHT WALL: FULL TEA COUNTER (Marble Top, Espresso Machine, Pastry Dome)
    // ------------------------------------------------------------------
    const counterGroup = new THREE.Group();
    counterGroup.position.set(5.85, 0, -1.2);
    const counterBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.25, 5.2), darkWalnutMat);
    counterBase.position.y = 0.625;
    counterBase.castShadow = true;
    counterBase.receiveShadow = true;
    counterGroup.add(counterBase);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.1, 5.45), marbleMat);
    counterTop.position.y = 1.3;
    counterTop.receiveShadow = true;
    counterGroup.add(counterTop);
    registerStation(counterBase, 'counter', 'The Tea Counter');
    registerStation(counterTop, 'counter', 'The Tea Counter');

    // Espresso Machine with Brass Trim
    const espressoBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.62, 0.88),
      new THREE.MeshStandardMaterial({ color: 0x26282e, roughness: 0.28, metalness: 0.72 })
    );
    espressoBody.position.set(0.15, 1.66, -1.4);
    espressoBody.castShadow = true;
    counterGroup.add(espressoBody);
    const brassBand = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.9), brassMat);
    brassBand.position.set(0.15, 1.92, -1.4);
    counterGroup.add(brassBand);

    // Glass Pastry Dome
    const pastryBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 20), woodMat);
    pastryBase.position.set(-0.2, 1.38, 1.35);
    counterGroup.add(pastryBase);
    const pastryDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 18, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, roughness: 0.08, metalness: 0.2 })
    );
    pastryDome.position.set(-0.2, 1.4, 1.35);
    counterGroup.add(pastryDome);

    // Interactive Counter Drink Cup
    const counterDrinkGroup = new THREE.Group();
    counterDrinkGroup.position.set(-0.25, 1.35, 0.1);
    const counterCupMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.38, 24), porcelainMat);
    counterCupMesh.position.y = 0.19;
    counterDrinkGroup.add(counterCupMesh);
    const counterLiquidMat = new THREE.MeshStandardMaterial({ color: 0xc4864b, roughness: 0.18 });
    const counterLiquid = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 24), counterLiquidMat);
    counterLiquid.position.y = 0.35;
    counterDrinkGroup.add(counterLiquid);
    const counterPourStream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.85, 8),
      new THREE.MeshBasicMaterial({ color: 0xc4864b, transparent: true, opacity: 0 })
    );
    counterPourStream.position.y = 0.74;
    counterDrinkGroup.add(counterPourStream);
    counterGroup.add(counterDrinkGroup);
    scene.add(counterGroup);

    // ------------------------------------------------------------------
    // RIGHT-FRONT: PRIVATE BOOTH (Tufted Velvet + Open Notebook + Warm Lamp)
    // ------------------------------------------------------------------
    const boothGroup = new THREE.Group();
    boothGroup.position.set(4.8, 0, 3.2);
    const boothSeat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.85, 2.6), velvetMat);
    boothSeat.position.set(0.85, 0.425, 0);
    boothSeat.castShadow = true;
    boothGroup.add(boothSeat);
    const boothBack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.85, 2.6), velvetMat);
    boothBack.position.set(1.35, 0.98, 0);
    boothGroup.add(boothBack);
    const boothTable = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 1.9), woodMat);
    boothTable.position.set(-0.25, 0.96, 0);
    boothTable.castShadow = true;
    boothGroup.add(boothTable);
    const notebook = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.04, 0.65),
      new THREE.MeshStandardMaterial({ color: 0xf4e8d1, roughness: 0.85 })
    );
    notebook.position.set(-0.22, 1.03, 0.08);
    notebook.rotation.y = 0.18;
    boothGroup.add(notebook);
    registerStation(boothTable, 'booth', 'Private Booth — Spill Your Tea');
    registerStation(notebook, 'booth', 'Private Booth — Spill Your Tea');
    scene.add(boothGroup);

    // ------------------------------------------------------------------
    // LEFT-FRONT: POLL CORNER (Bistro Table + Wooden A-Frame Chalkboard)
    // ------------------------------------------------------------------
    const pollGroup = new THREE.Group();
    pollGroup.position.set(-4.6, 0, 2.6);
    const pollTable = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.1, 24), woodMat);
    pollTable.position.y = 0.96;
    pollTable.castShadow = true;
    pollGroup.add(pollTable);
    const pollLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.28, 0.96, 12), brassMat);
    pollLeg.position.y = 0.48;
    pollGroup.add(pollLeg);
    const chalkboard = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 1.15, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x1b2126, roughness: 0.9 })
    );
    chalkboard.position.set(-0.95, 0.85, -0.6);
    chalkboard.rotation.y = 0.55;
    pollGroup.add(chalkboard);
    registerStation(pollTable, 'polls', 'Poll Corner');
    registerStation(chalkboard, 'polls', 'Poll Corner');
    scene.add(pollGroup);

    // ------------------------------------------------------------------
    // BACK-RIGHT: COMMUNITY LOUNGE (Bookshelf + Candles + Retro Jukebox)
    // ------------------------------------------------------------------
    const loungeGroup = new THREE.Group();
    loungeGroup.position.set(5.1, 0, -4.5);
    const shelfFrame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.6, 0.55), darkWalnutMat);
    shelfFrame.position.set(0, 1.8, -0.95);
    shelfFrame.castShadow = true;
    loungeGroup.add(shelfFrame);
    const bookColors = [0x8c2f39, 0xd4a373, 0x3d5a80, 0x4f772d, 0x6d597a, 0xb56576];
    for (let row = 0; row < 4; row++) {
      for (let b = 0; b < 6; b++) {
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.44, 0.36),
          new THREE.MeshStandardMaterial({ color: bookColors[(row + b) % bookColors.length], roughness: 0.78 })
        );
        book.position.set(-0.68 + b * 0.27, 0.65 + row * 0.8, -0.82);
        loungeGroup.add(book);
      }
    }
    const jukebox = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.95, 0.95),
      new THREE.MeshStandardMaterial({ color: 0x3b1228, roughness: 0.32, metalness: 0.45 })
    );
    jukebox.position.set(1.2, 0.975, 0.35);
    loungeGroup.add(jukebox);
    const jukeArch = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.05, 10, 20, Math.PI), neonMat1);
    jukeArch.position.set(0.71, 1.82, 0.35);
    jukeArch.rotation.y = Math.PI / 2;
    loungeGroup.add(jukeArch);
    registerStation(shelfFrame, 'lounge', 'Community Lounge');
    registerStation(jukebox, 'lounge', 'Community Lounge');
    scene.add(loungeGroup);

    // Potted Monstera / Indoor Plants Flanking the Confession Wall
    [[-4.6, -5.2], [-5.8, 4.4], [5.8, 4.8]].forEach(([px, pz]) => {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.26, 0.62, 14),
        new THREE.MeshStandardMaterial({ color: 0x8c4a32, roughness: 0.85 })
      );
      pot.position.set(px, 0.31, pz);
      pot.castShadow = true;
      scene.add(pot);
      const plant = new THREE.Group();
      plant.position.set(px, .59, pz);
      const stemMat = new THREE.MeshStandardMaterial({ color:0x345f36, roughness:.74 });
      const leafMat = new THREE.MeshStandardMaterial({ color:0x3f7451, roughness:.68, side:THREE.DoubleSide });
      const leafShape = new THREE.Shape();
      leafShape.moveTo(0,0);
      leafShape.bezierCurveTo(-.31,.16,-.28,.47,0,.7);
      leafShape.bezierCurveTo(.28,.47,.31,.16,0,0);
      const leafGeo = new THREE.ShapeGeometry(leafShape, 14);
      const pos = leafGeo.attributes.position;
      for (let j=0;j<pos.count;j++) pos.setZ(j, Math.sin(pos.getY(j)*4)*.09 - Math.abs(pos.getX(j))*.20);
      leafGeo.computeVertexNormals();
      for (let j=0;j<10;j++) {
        const angle = j * 2.4;
        const height = .28 + (j%4)*.15;
        const end = new THREE.Vector3(Math.cos(angle)*.23,height,Math.sin(angle)*.23);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(.009,.014,end.length(),6),stemMat);
        stem.position.copy(end).multiplyScalar(.5);
        stem.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),end.clone().normalize());
        plant.add(stem);
        const leaf = new THREE.Mesh(leafGeo,leafMat);
        leaf.position.copy(end);
        leaf.rotation.set(.85,angle, (j%2 ? 1 : -1)*.24);
        leaf.scale.setScalar(.76 + (j%3)*.10);
        leaf.castShadow = !mobile;
        plant.add(leaf);
      }
      scene.add(plant);
    });

    // Hanging Industrial Brass & Smoked-Glass Edison Pendant Lamps + Volumetric Cones
    const pendantLights = [];
    const lampGlowMat = new THREE.SpriteMaterial({
      map: textures.glowTex, color: 0xffcf87, opacity: .20, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending
    });
    [[-2.8, 4.7, 0.6], [0, 4.9, 0.6], [2.8, 4.7, 0.6], [5.2, 4.5, -1.2]].forEach(([px, py, pz]) => {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.6, 6), brassMat);
      cord.position.set(px, py + 0.8, pz);
      scene.add(cord);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.26, 18, 1, true), brassMat);
      shade.position.set(px, py, pz);
      scene.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), new THREE.MeshBasicMaterial({ color: initialTheme.three.pendant }));
      bulb.position.set(px, py - 0.1, pz);
      scene.add(bulb);
      pendantLights.push(bulb);
      const glow = new THREE.Sprite(lampGlowMat);
      glow.position.set(px, py - .14, pz);
      glow.scale.set(.9, .8, 1);
      scene.add(glow);
    });

    // Soft Volumetric Rising Steam Particles (Hero Cup + Trending Table)
    const steamCount = 65;
    const steamGeo = new THREE.BufferGeometry();
    const steamPos = new Float32Array(steamCount * 3);
    for (let i = 0; i < steamCount; i++) {
      steamPos[i * 3] = (Math.random() - 0.5) * 0.45;
      steamPos[i * 3 + 1] = 1.4 + Math.random() * 2.0;
      steamPos[i * 3 + 2] = 0.6 + (Math.random() - 0.5) * 0.45;
    }
    steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
    const steamMat = new THREE.PointsMaterial({
      map: textures.glowTex, color: 0xfff5e6, size: 0.34, transparent: true, opacity: 0.32, depthWrite: false
    });
    const steamPoints = new THREE.Points(steamGeo, steamMat);
    scene.add(steamPoints);

    // Window-local precipitation: rain streaks, snow and drifting petals.
    const weatherCount = mobile ? 64 : 140;
    const weatherGeo = new THREE.BufferGeometry();
    const weatherPos = new Float32Array(weatherCount * 3);
    const rainPositions = new Float32Array(weatherCount * 6);
    for (let i = 0; i < weatherCount; i++) {
      weatherPos[i * 3] = (Math.random() - .5) * 5.45;
      weatherPos[i * 3 + 1] = (Math.random() - .5) * 3.5;
      weatherPos[i * 3 + 2] = -.035;
    }
    weatherGeo.setAttribute('position', new THREE.BufferAttribute(weatherPos, 3));
    const weatherMat = new THREE.PointsMaterial({map: textures.glowTex, color: initialTheme.three.pendant,
      size: .06, transparent: true, opacity: .85, depthWrite: false});
    const weatherPoints = new THREE.Points(weatherGeo, weatherMat);
    weatherPoints.frustumCulled = false;
    windowGroup.add(weatherPoints);
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({
      color: 0xb5cdec, transparent: true, opacity: .43, depthWrite: false
    }));
    rain.frustumCulled = false;
    windowGroup.add(rain);

    // Store refs for dynamic updates
    sceneRefs.current = {
      THREE, scene, camera, renderer,
      ambientLight, neonLight1, neonLight2,
      pendantLights, weatherMat, cityMaterial, steamMat, neonMat1, neonMat2,
      notesGroup, hitboxesGroup, pinsGroup, noteMeshes: [], noteHitboxes: [],
      counterLiquidMat, counterPourStream,
      pourAnim: 0
    };

    // Raycasting & Drag-to-Look
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDragging = false;
    let dragDistance = 0;
    let activePointer = null;
    let lastTouchEnd = -Infinity;
    let startedInIntro = true;
    let prevPointer = { x: 0, y: 0 };
    let yawOffset = 0;
    let pitchOffset = 0;
    let roamYaw = 0, roamPitch = 0, wasExploring = false;
    const roamPosition = new THREE.Vector3(0, 1.72, 5.85);
    const roamDirection = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    let wheelImpulse = 0;
    const canWalk = (x,z) => {
      if (x < -6.1 || x > 6.1 || z < -5.15 || z > 6.65) return false;
      if (Math.hypot(x, z-.6) < 1.82 || Math.hypot(x+4.6,z-2.6) < 1.30) return false;
      if (x > 4.65 && z > -4.10 && z < 1.85) return false;
      if (x > 3.55 && z > 1.80 && z < 4.75) return false;
      if (x > 3.85 && z < -3.50) return false;
      return true;
    };
    const walk = (dx,dz) => {
      // Substeps prevent tunneling through collision boundaries on a slower phone.
      const steps = Math.max(1, Math.ceil(Math.hypot(dx,dz) / .12));
      const sx = dx/steps, sz = dz/steps;
      for (let i=0; i<steps; i++) {
        if (canWalk(roamPosition.x+sx, roamPosition.z)) roamPosition.x += sx;
        if (canWalk(roamPosition.x, roamPosition.z+sz)) roamPosition.z += sz;
      }
    };
    const onWheel = (e) => {
      if (!stateRef.current.freeExplore || stateRef.current.showIntro || stateRef.current.overlayOpen) return;
      e.preventDefault();
      wheelImpulse = Math.max(-1.6, Math.min(1.6, wheelImpulse + e.deltaY * .006));
    };
    const onKey = (e) => {
      const key = e.key.toLowerCase();
      if (!['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)) return;
      if (e.type === 'keyup') { moveKeys.current.delete(key); return; }
      if (!stateRef.current.freeExplore || stateRef.current.showIntro || stateRef.current.overlayOpen ||
          /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '') || e.target?.isContentEditable) return;
      e.preventDefault(); moveKeys.current.add(key);
    };
    const clearKeys = () => {
      moveKeys.current.clear();
      touchMove.current.x = 0; touchMove.current.y = 0;
    };

    const getPointer = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return {
        x: ((clientX - rect.left) / rect.width) * 2 - 1,
        y: -((clientY - rect.top) / rect.height) * 2 + 1,
        rawX: clientX,
        rawY: clientY
      };
    };

    const onPointerDown = (e) => {
      if (stateRef.current.showIntro || stateRef.current.overlayOpen || activePointer !== null ||
          (e.pointerType === 'mouse' && e.button !== 0)) return;
      // The second finger is not "primary" on iOS if the first is on the joystick.
      // It must still be able to rotate the camera independently.
      if (e.pointerType === 'touch') {
        if (e.cancelable) e.preventDefault();
        setHoveredNoteId(null); setHoveredStation(null);
      } else renderer.domElement.focus({preventScroll:true});
      isDragging = true;
      dragDistance = 0;
      activePointer = e.pointerId;
      try { renderer.domElement.setPointerCapture?.(e.pointerId); } catch {}
      const p = getPointer(e);
      prevPointer = { x: p.rawX, y: p.rawY };
    };

    const onPointerMove = (e) => {
      if (stateRef.current.showIntro || stateRef.current.overlayOpen) {
        if (stateRef.current.hoveredNoteId) setHoveredNoteId(null);
        return;
      }
      const p = getPointer(e);
      if (isDragging && e.pointerId === activePointer) {
        const dx = p.rawX - prevPointer.x;
        const dy = p.rawY - prevPointer.y;
        dragDistance += Math.hypot(dx, dy);
        if (stateRef.current.freeExplore) {
          const touch = e.pointerType === 'touch';
          roamYaw -= dx * (touch ? .007 : .004);
          roamPitch = Math.max(-1.20, Math.min(1.20, roamPitch - dy * (touch ? .0055 : .0035)));
        } else {
          yawOffset = Math.max(-0.5, Math.min(0.5, yawOffset - dx * 0.0025));
          pitchOffset = Math.max(-0.2, Math.min(0.2, pitchOffset - dy * 0.002));
        }
        prevPointer = { x: p.rawX, y: p.rawY };
        return;
      }
      if (e.pointerType === 'touch' || (activePointer !== null && e.pointerId !== activePointer)) return;
      pointer.set(p.x, p.y);
      raycaster.setFromCamera(pointer, camera);

      // Anti-flicker raycasting: check both static wall hitboxes AND the currently hovered note mesh itself
      const currentHoveredMesh = sceneRefs.current.noteMeshes.find(
        (m) => m.userData.noteId === stateRef.current.hoveredNoteId
      );
      const noteTargets = currentHoveredMesh
        ? [currentHoveredMesh, ...sceneRefs.current.noteHitboxes]
        : sceneRefs.current.noteHitboxes;

      const noteHits = raycaster.intersectObjects(noteTargets, false);
      if (noteHits.length > 0) {
        const hitId = noteHits[0].object.userData.noteId;
        renderer.domElement.style.cursor = 'pointer';
        if (stateRef.current.hoveredNoteId !== hitId) setHoveredNoteId(hitId);
        setHoveredStation(null);
        return;
      }

      if (stateRef.current.hoveredNoteId) setHoveredNoteId(null);

      const stationHits = raycaster.intersectObjects(stationMeshes, false);
      if (stationHits.length > 0) {
        const obj = stationHits[0].object;
        renderer.domElement.style.cursor = 'pointer';
        if (obj.userData.label) setHoveredStation(obj.userData.label);
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredStation(null);
      }
    };

    const finishPointer = (e, cancelled = false) => {
      if (activePointer !== e.pointerId) return;
      const touch = e.pointerType === 'touch';
      const moved = Math.hypot(touchMove.current.x, touchMove.current.y) > .05;
      const isTap = !cancelled && dragDistance <= 8 && !moved;
      isDragging = false;
      activePointer = null;
      if (touch) {
        lastTouchEnd = performance.now();
        // Native click is not reliable for second touch pointers.
        if (isTap) onSceneTap(e);
      }
    };
    const onPointerUp = e => finishPointer(e);
    const onPointerCancel = e => finishPointer(e, true);
    const onLostCapture = e => finishPointer(e, true);
    const onBlur = () => {
      clearKeys();
      isDragging = false;
      activePointer = null;
      dragDistance = 100;
      wheelImpulse = 0;
    };
    const onVisibilityChange = () => { if (document.hidden) onBlur(); };
    const onPointerLeave = () => {
      if (!isDragging) { setHoveredNoteId(null); setHoveredStation(null); }
    };

    const onSceneTap = (e) => {
      if (stateRef.current.showIntro || stateRef.current.overlayOpen || dragDistance > 8) return;
      const p = getPointer(e);
      pointer.set(p.x, p.y);
      raycaster.setFromCamera(pointer, camera);
      const currentHoveredMesh = sceneRefs.current.noteMeshes.find(
        (m) => m.userData.noteId === stateRef.current.hoveredNoteId
      );
      const noteTargets = currentHoveredMesh
        ? [currentHoveredMesh, ...sceneRefs.current.noteHitboxes]
        : sceneRefs.current.noteHitboxes;
      const noteHits = raycaster.intersectObjects(noteTargets, false);
      if (noteHits.length > 0) {
        soundEngine.playSfx('paper');
        callbacks.current.onSelectNote(noteHits[0].object.userData.noteId);
        return;
      }
      const stationHits = raycaster.intersectObjects(stationMeshes, false);
      if (stationHits.length > 0) {
        const sid = stationHits[0].object.userData.stationId;
        soundEngine.playSfx('pop');
        yawOffset = 0;
        pitchOffset = 0;
        callbacks.current.onSelectStation(sid);
      }
    };

    const onClick = e => {
      if (e.pointerType === 'touch' || performance.now() - lastTouchEnd < 700) return;
      onSceneTap(e);
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerCancel);
    renderer.domElement.addEventListener('lostpointercapture', onLostCapture);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('click', onClick);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(getDpr(w,h));
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Animation Loop
    let rafId;
    const clock = new THREE.Clock();
    const targetPos = new THREE.Vector3(0, 3.2, 7.6);
    const lookTarget = new THREE.Vector3(0, 2.1, -1.2);
    const currentLook = new THREE.Vector3(0, 1.4, 0.6);

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (stateRef.current.paused || document.hidden) return;

      const dt = Math.min(clock.getDelta(), mobile ? .1 : .05);
      const elapsed = clock.elapsedTime;
      const motionMult = stateRef.current.reducedMotion ? 0 : 1.0;

      if (stateRef.current.showIntro) {
        const angle = elapsed * 0.35 * motionMult;
        const radius = 2.4 + Math.min(elapsed * 0.25, 2.5) * motionMult;
        camera.position.set(
          Math.sin(angle) * radius,
          1.78 + Math.sin(elapsed * 0.5) * 0.18 * motionMult,
          0.6 + Math.cos(angle) * radius
        );
        camera.lookAt(0, 1.32, 0.6);
        const fill = stateRef.current.reducedMotion ? 1 : Math.min(1, elapsed / 3.4);
        heroLiquid.position.y = 0.06 + fill * 0.22;
        pourStream.visible = fill < 0.96;
      } else {
        pourStream.visible = false;
        heroLiquid.position.y = 0.28;
        const station = stateRef.current.activeStation;
        const preset = CAMERA_PRESETS[station] || CAMERA_PRESETS.overview;

        // Subtle camera focus nudge when hovering a note on the Confession Wall
        const hoveredMesh = !stateRef.current.overlayOpen
          ? sceneRefs.current.noteMeshes.find((m) => m.userData.noteId === stateRef.current.hoveredNoteId)
          : null;

        if (stateRef.current.freeExplore) {
          if (!wasExploring) {
            // Enter walking mode from an accessible spot, never from inside furniture.
            const x = Math.max(-6.0,Math.min(6.0,camera.position.x));
            const z = Math.max(-5.0,Math.min(6.3,camera.position.z));
            if (mobile && startedInIntro) {
              // Begin at the entrance-facing aisle, not beside the animated intro cup.
              roamPosition.set(0,1.72,5.85);
              roamYaw = 0; roamPitch = 0;
              camera.position.copy(roamPosition);
            } else {
              if (canWalk(x,z)) roamPosition.set(x,1.72,z);
              else roamPosition.set(0,1.72,5.85);
              camera.getWorldDirection(roamDirection);
              roamYaw = Math.atan2(-roamDirection.x,-roamDirection.z);
              roamPitch = Math.max(-.55,Math.min(.55,Math.asin(roamDirection.y)));
            }
            startedInIntro = false;
            wasExploring = true;
          }
          fwd.set(-Math.sin(roamYaw),0,-Math.cos(roamYaw));
          const keys = moveKeys.current;
          const forward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - touchMove.current.y;
          const side = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + touchMove.current.x;
          const norm = Math.max(1, Math.hypot(forward,side));
          const stride = (mobile ? 3.35 : 2.75) * dt;
          const wheelStep = wheelImpulse * Math.min(1, dt*9);
          wheelImpulse -= wheelStep;
          walk(fwd.x*(forward/norm*stride+wheelStep) + Math.cos(roamYaw)*side/norm*stride,
               fwd.z*(forward/norm*stride+wheelStep) - Math.sin(roamYaw)*side/norm*stride);
          targetPos.copy(roamPosition);
          if (import.meta.env.DEV) {
            renderer.domElement.dataset.roamX = roamPosition.x.toFixed(3);
            renderer.domElement.dataset.roamZ = roamPosition.z.toFixed(3);
            renderer.domElement.dataset.roamYaw = roamYaw.toFixed(3);
          }
          lookTarget.set(roamPosition.x - Math.sin(roamYaw)*Math.cos(roamPitch)*5,
            roamPosition.y + Math.sin(roamPitch)*5,
            roamPosition.z - Math.cos(roamYaw)*Math.cos(roamPitch)*5);
        } else if (station === 'wall') {
          wasExploring = false; clearKeys(); wheelImpulse=0;
          const aspectPullback = Math.max(0, Math.min(7.5, 6.35 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect) - 5.55));
          const nudgeX = hoveredMesh ? hoveredMesh.userData.origPos.x * 0.18 : 0;
          const nudgeY = hoveredMesh ? (hoveredMesh.userData.origPos.y - preset.target[1]) * 0.18 : 0;
          const nudgeZ = hoveredMesh ? -0.35 : 0;
          targetPos.set(
            preset.pos[0] + yawOffset * 1.6 + nudgeX,
            preset.pos[1] + pitchOffset * 0.9 + nudgeY,
            preset.pos[2] + aspectPullback + nudgeZ
          );
          lookTarget.set(
            preset.target[0] + nudgeX * 1.15,
            preset.target[1] + nudgeY * 1.15,
            preset.target[2]
          );
        } else {
          wasExploring = false; clearKeys(); wheelImpulse=0;
          targetPos.set(
            preset.pos[0] + yawOffset * 2.0,
            preset.pos[1] + pitchOffset * 1.2,
            preset.pos[2]
          );
          lookTarget.set(preset.target[0], preset.target[1], preset.target[2]);
        }
        if (mobile && stateRef.current.freeExplore) {
          // A first-person turn shouldn't lag behind a swipe or drift as the player walks.
          camera.position.lerp(targetPos, stateRef.current.reducedMotion ? 1 : 1 - Math.exp(-16 * dt));
          currentLook.copy(lookTarget).sub(roamPosition).add(camera.position);
          camera.lookAt(currentLook);
        } else {
          camera.position.lerp(targetPos, stateRef.current.reducedMotion ? 1 : 1 - Math.exp(-4.7 * dt));
          currentLook.lerp(lookTarget, stateRef.current.reducedMotion ? 1 : 1 - Math.exp(-5.3 * dt));
          camera.lookAt(currentLook);
        }
      }

      // Animate Steam
      const totalEng = stateRef.current.posts.reduce(
        (acc, p) => acc + (p.comments?.length || 0) + Object.values(p.reactions || {}).reduce((a, b) => a + b, 0),
        0
      );
      const steamSpeed = (0.35 + Math.min(0.55, totalEng * 0.004)) * motionMult;
      const sArr = steamGeo.attributes.position.array;
      for (let i = 0; i < steamCount; i++) {
        sArr[i * 3 + 1] += dt * steamSpeed;
        sArr[i * 3] += Math.sin(elapsed * 1.5 + i) * 0.002 * motionMult;
        if (sArr[i * 3 + 1] > 3.4) {
          sArr[i * 3 + 1] = 1.4;
          sArr[i * 3] = (Math.random() - 0.5) * 0.45;
        }
      }
      steamGeo.attributes.position.needsUpdate = true;

      // Animate 3D Confession Wall Notes (smooth hover zoom-in to read directly from paper!)
      const activeHoverId = !stateRef.current.overlayOpen ? stateRef.current.hoveredNoteId : null;
      sceneRefs.current.noteMeshes.forEach((mesh) => {
        const isSel = mesh.userData.noteId === stateRef.current.selectedNoteId;
        const isHov = mesh.userData.noteId === activeHoverId;
        const orig = mesh.userData.origPos;
        const origRot = mesh.userData.origRot;

        if (isSel || isHov) {
          const targetX = orig.x * 0.45;
          const targetY = Math.max(2.35, Math.min(3.6, orig.y));
          const targetZ = orig.z + (isSel ? 2.35 : 2.15);
          mesh.position.lerp(new THREE.Vector3(targetX, targetY, targetZ), 0.12);
          mesh.scale.lerp(new THREE.Vector3(1.75, 1.75, 1.75), 0.12);
          mesh.rotation.z += (0 - mesh.rotation.z) * 0.14;
          mesh.rotation.x += (0 - mesh.rotation.x) * 0.14;
          mesh.rotation.y += (0 - mesh.rotation.y) * 0.14;
          if (mesh.material.emissiveIntensity !== undefined) {
            mesh.material.emissiveIntensity += (0.14 - mesh.material.emissiveIntensity) * 0.12;
          }
        } else {
          mesh.position.lerp(orig, 0.12);
          mesh.scale.lerp(new THREE.Vector3(1, 1, 1), 0.12);
          mesh.rotation.z += (origRot.z - mesh.rotation.z) * 0.12;
          mesh.rotation.x += (0 - mesh.rotation.x) * 0.12;
          mesh.rotation.y += (0 - mesh.rotation.y) * 0.12;
          if (mesh.material.emissiveIntensity !== undefined) {
            mesh.material.emissiveIntensity += (0 - mesh.material.emissiveIntensity) * 0.12;
          }
        }
      });

      // Animate weather only within the window; keep rain out of the café.
      const wType = (THEMES[stateRef.current.themeKey] || THEMES.midnight).three.weather;
      rain.visible = wType === 'rain';
      weatherPoints.visible = ['snow', 'leaves', 'sakura'].includes(wType);
      const wArr = weatherGeo.attributes.position.array;
      for (let i = 0; i < weatherCount; i++) {
        const k = i * 3;
        wArr[k + 1] -= dt * (wType === 'rain' ? 2.0 : .35) * motionMult;
        wArr[k] += Math.sin(elapsed * .8 + i) * dt * .06 * motionMult;
        if (wArr[k + 1] < -1.72) wArr[k + 1] = 1.72;
        if (wArr[k] < -2.72) wArr[k] = 2.72;
        if (wArr[k] > 2.72) wArr[k] = -2.72;
        rainPositions.set([wArr[k], wArr[k + 1], -.045,
          wArr[k] + .035, Math.min(1.77, wArr[k + 1] + .18), -.045], i * 6);
      }
      weatherGeo.attributes.position.needsUpdate = true;
      rainGeo.attributes.position.needsUpdate = true;

      // Animate Tea Counter Pouring
      if (sceneRefs.current.pourAnim > 0) {
        sceneRefs.current.pourAnim = Math.max(0, sceneRefs.current.pourAnim - dt * 0.7);
        counterPourStream.material.opacity = sceneRefs.current.pourAnim * 0.9;
        counterLiquid.position.y = 0.18 + (1 - sceneRefs.current.pourAnim) * 0.17;
      } else {
        counterPourStream.material.opacity = 0;
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
      renderer.domElement.removeEventListener('lostpointercapture', onLostCapture);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('click', onClick);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', onResize);
      const disposed = new Set();
      const dispose = resource => {
        if (resource && !disposed.has(resource)) { disposed.add(resource); resource.dispose?.(); }
      };
      scene.traverse(object => {
        dispose(object.geometry);
        for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
          if (!material) continue;
          Object.values(material).filter(value => value?.isTexture).forEach(dispose);
          dispose(material);
        }
        dispose(object.shadow?.map);
      });
      Object.values(textures).forEach(dispose);
      renderer.dispose();
      renderer.domElement.remove();
      sceneRefs.current = {};
    };
  }, [threeReady, webglError]);

  useEffect(() => {
    if (overlayOpen || paused || !freeExplore || showIntro) {
      moveKeys.current.clear();
      touchMove.current.x = 0; touchMove.current.y = 0;
    }
  }, [overlayOpen, paused, freeExplore, showIntro]);

  // Dynamically update 3D Environment, Lighting, Materials & Weather on Theme Switch
  useEffect(() => {
    const r = sceneRefs.current;
    if (!r || !r.scene || !r.THREE) return;
    const t = THEMES[themeKey] || THEMES.midnight;
    r.scene.background.setHex(t.three.bg);
    r.scene.fog.color.setHex(t.three.fog);
    r.ambientLight.color.setHex(t.three.ambient);
    r.neonLight1.color.setHex(t.three.neon1);
    r.neonLight2.color.setHex(t.three.neon2);
    r.neonMat1.color.setHex(t.three.neon1);
    r.neonMat2.color.setHex(t.three.neon2);
    r.pendantLights.forEach((b) => b.material.color.setHex(t.three.pendant));
    r.weatherMat.color.setHex(t.three.weather === 'snow' ? 0xffffff : t.three.pendant);
    r.cityMaterial.color.setHex(t.three.weather === 'snow' ? 0xb7d1ef : t.three.weather === 'sakura' ? 0xffc7d7 : 0xffffff);
  }, [themeKey, threeReady]);

  // Dynamically update Tea Counter drink liquid color
  useEffect(() => {
    const r = sceneRefs.current;
    if (!r || !r.counterLiquidMat || !drinkConfig) return;
    r.counterLiquidMat.color.set(drinkConfig.color || '#c4864b');
    r.counterPourStream.material.color.set(drinkConfig.color || '#c4864b');
  }, [drinkConfig, threeReady]);

  // Sync 3D Confession Wall Notes (12 ultra-crisp 1024x1280 textured cotton paper notes)
  useEffect(() => {
    const r = sceneRefs.current;
    if (!r || !r.notesGroup || !r.THREE || !r.renderer) return;
    const THREE = r.THREE;

    const clearGroup = (grp) => {
      while (grp.children.length > 0) {
        const child = grp.children[0];
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (child.material.map) child.material.map.dispose();
          child.material.dispose();
        }
        grp.remove(child);
      }
    };
    clearGroup(r.notesGroup);
    clearGroup(r.hitboxesGroup);
    clearGroup(r.pinsGroup);
    r.noteMeshes = [];
    r.noteHitboxes = [];

    const maxAniso = Math.min(16, r.renderer.capabilities.getMaxAnisotropy());
    const paperPalette = ['#f8f0df', '#efe0c6', '#f7e5e9', '#e4ece4', '#ece6f5', '#faf4d7'];
    const visiblePosts = posts.slice(0, 12);
    const pinMat = new THREE.MeshStandardMaterial({ color: 0xd4a853, roughness: 0.28, metalness: 0.85 });
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xd4a853, transparent: true, opacity: 0.45, roughness: 0.7 });
    const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });

    visiblePosts.forEach((post, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);

      // ULTRA-CRISP 1024 x 1280 High-DPI Canvas Texture
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 1280;
      const ctx = canvas.getContext('2d');

      // Base matte cotton paper
      ctx.fillStyle = paperPalette[idx % paperPalette.length];
      ctx.fillRect(0, 0, 1024, 1280);

      // Subtle paper fiber grain
      for (let f = 0; f < 900; f++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(110,85,60,0.035)' : 'rgba(255,255,255,0.12)';
        ctx.fillRect(Math.random() * 1024, Math.random() * 1280, 6, 3);
      }

      // Faint notebook rules
      ctx.strokeStyle = 'rgba(120,95,80,0.11)';
      ctx.lineWidth = 2;
      for (let ly = 210; ly < 1100; ly += 84) {
        ctx.beginPath();
        ctx.moveTo(64, ly);
        ctx.lineTo(960, ly);
        ctx.stroke();
      }

      // Category Pill Header (30px bold)
      const catText = (post.category || 'Confession').toUpperCase();
      ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
      const pillW = Math.min(860, ctx.measureText(catText).width + 56);
      ctx.fillStyle = 'rgba(74, 18, 44, 0.12)';
      ctx.fillRect(64, 72, pillW, 56);
      ctx.fillStyle = '#5c1a38';
      ctx.fillText(catText, 92, 111);

      // Crisp High-Contrast Dark Ink Confession Body (44px Georgia Serif — 9 lines readable!)
      ctx.fillStyle = '#181216';
      ctx.font = '500 44px "Georgia", "Times New Roman", serif';
      const words = (post.text || '').split(/\s+/);
      let line = '';
      let y = 210;
      const maxWidth = 896;
      const lineHeight = 76;
      for (let i = 0; i < words.length; i++) {
        const test = line + words[i] + ' ';
        if (ctx.measureText(test).width > maxWidth && line) {
          ctx.fillText(line.trim(), 64, y);
          line = words[i] + ' ';
          y += lineHeight;
          if (y > 1030) {
            line = line.trim() + '...';
            break;
          }
        } else {
          line = test;
        }
      }
      if (y <= 1050 && line.trim()) ctx.fillText(line.trim(), 64, y);

      // Footer Divider & Metadata (28px)
      ctx.strokeStyle = 'rgba(24,18,22,0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(64, 1125);
      ctx.lineTo(960, 1125);
      ctx.stroke();

      ctx.fillStyle = '#4a3540';
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      const nick = (post.authorName || 'Anonymous').slice(0, 22);
      ctx.fillText(`— ${nick}`, 64, 1185);

      const totalReact = Object.values(post.reactions || {}).reduce((a, b) => a + (b || 0), 0);
      const totalComm = (post.comments || []).length;
      const remLabel = new Date(post.expiresAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const rightMeta = `${remLabel}  •  ♥ ${totalReact}  •  💬 ${totalComm}`;
      const rightW = ctx.measureText(rightMeta).width;
      ctx.fillText(rightMeta, Math.max(460, 960 - rightW), 1185);

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = maxAniso;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.encoding = THREE.sRGBEncoding;
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;

      // 4:5 Portrait Plane with subtle curled bottom corners
      const geo = new THREE.PlaneGeometry(1.06, 1.32, 6, 6);
      const posAttr = geo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const xv = posAttr.getX(i);
        const yv = posAttr.getY(i);
        const bottomFactor = Math.max(0, -yv / 0.66);
        posAttr.setZ(i, bottomFactor * bottomFactor * (0.025 + Math.abs(xv) * 0.02));
      }
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.92,
        metalness: 0.0,
        emissive: new THREE.Color(0xfff8ed),
        emissiveIntensity: 0,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(geo, mat);
      const origPos = new THREE.Vector3(-2.1 + col * 1.4, 4.4 - row * 1.36, -5.66);
      mesh.position.copy(origPos);
      mesh.rotation.z = ((idx % 5) - 2) * 0.028;
      mesh.castShadow = true;
      mesh.userData = {
        noteId: post.id,
        origPos: origPos.clone(),
        origRot: mesh.rotation.clone()
      };
      r.notesGroup.add(mesh);
      r.noteMeshes.push(mesh);

      // Static Invisible Hitbox at pinned wall slot (prevents hover jitter!)
      const hitbox = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 1.38), hitboxMat);
      hitbox.position.copy(origPos);
      hitbox.userData = { noteId: post.id };
      r.hitboxesGroup.add(hitbox);
      r.noteHitboxes.push(hitbox);

      // Static Pushpin or Washi Tape staying pinned on the corkboard
      if (idx % 2 === 0) {
        const pin = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), pinMat);
        pin.position.set(origPos.x, origPos.y + 0.58, -5.69);
        r.pinsGroup.add(pin);
      } else {
        const tape = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.09), tapeMat);
        tape.position.set(origPos.x, origPos.y + 0.61, -5.69);
        tape.rotation.z = ((idx % 3) - 1) * 0.1;
        r.pinsGroup.add(tape);
      }
    });
  }, [wallSignature, threeReady, fontsLoaded]);

  // Graceful non-WebGL Fallback
  if (webglError) {
    return (
      <div className="fixed inset-0 z-0 flex items-center justify-center bg-gradient-to-br from-[#140c24] via-[#2b0f26] to-[#121017] p-6 text-center">
        <div className="max-w-md rounded-2xl border border-amber-400/20 bg-black/40 p-6 backdrop-blur-md">
          <Coffee className="mx-auto mb-3 h-10 w-10 text-amber-400" />
          <h2 className="font-serif text-xl text-white">Café Lounge (Lite Mode)</h2>
          <p className="mt-2 text-sm text-purple-200/80">
            WebGL 3D rendering is unavailable on this device. You can still browse, post, vote and comment.
          </p>
          {showIntro && <button className="mt-5 rounded-full bg-amber-300 px-5 py-3 font-semibold text-slate-950" onClick={() => onIntroComplete(true)}>Enter the café</button>}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-0 overflow-hidden">
      <div ref={mountRef} className="h-full w-full" />
      {freeExplore && !showIntro && !overlayOpen && !paused && (
        <>
        <TouchMovePad vectorRef={touchMove} />
        <div className="stt-desktop-move fixed bottom-[90px] left-4 z-20 flex flex-col gap-2 rounded-2xl border border-white/15 bg-black/70 p-3 text-white shadow-xl backdrop-blur-md lg:bottom-20">
          <div className="text-[11px] font-semibold text-amber-200">Explore the café</div>
          <div className="hidden text-[11px] text-white/75 sm:block">Drag to look · Scroll to walk · WASD</div>
          <div className="grid w-[114px] grid-cols-3 gap-1">
            {['','w','','a','s','d'].map((key,i) => key ? (
              <button key={i} aria-label={{w:'Walk forward',a:'Walk left',s:'Walk backward',d:'Walk right'}[key]}
                onPointerDown={e=>{ e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setMoveKey(key,true); }}
                onPointerUp={()=>setMoveKey(key,false)} onPointerCancel={()=>setMoveKey(key,false)}
                onLostPointerCapture={()=>setMoveKey(key,false)}
                className="flex h-9 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-base font-semibold active:bg-amber-300 active:text-black"
                style={{touchAction:'none'}}>{{w:'↑',a:'←',s:'↓',d:'→'}[key]}</button>
            ) : <div key={i} />)}
          </div>
        </div>
        </>
      )}

      {/* Hover Station / Reading Note Tooltip */}
      {!showIntro && !overlayOpen && hoveredNoteId && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-20 -translate-x-1/2 rounded-full border border-amber-400/50 bg-black/80 px-4 py-1.5 text-xs font-medium tracking-wide text-amber-200 shadow-xl backdrop-blur-md">
          Reading note — <span className="font-semibold text-white">click to react, vote, or comment</span>
        </div>
      )}
      {!showIntro && !overlayOpen && !hoveredNoteId && hoveredStation && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-20 -translate-x-1/2 rounded-full border border-amber-400/40 bg-black/75 px-4 py-1.5 text-xs font-medium tracking-wide text-amber-200 shadow-lg backdrop-blur-md">
          Click to visit: <span className="font-semibold text-white">{hoveredStation}</span>
        </div>
      )}

      {/* Cinematic Opening Sequence Overlay */}
      {showIntro && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-between bg-gradient-to-b from-black/75 via-black/30 to-black/85 p-6 text-center transition-all duration-1000">
          <div className="flex w-full max-w-5xl items-center justify-between">
            <span className="rounded-full border border-white/15 bg-black/40 px-3 py-1 text-xs tracking-widest text-amber-300/90 uppercase backdrop-blur-md">
              Late-Night Café Experience
            </span>
            <button
              onClick={() => { soundEngine.playSfx('paper'); onIntroComplete(); }}
              className="rounded-full border border-white/20 bg-black/50 px-4 py-2 text-xs font-semibold text-white/90 backdrop-blur-md transition hover:border-pink-400 hover:text-pink-300"
            >
              Skip Intro →
            </button>
          </div>

          <div className="my-auto flex flex-col items-center">
            {/* Floating handwritten whispers emerging from steam */}
            <div className={`mb-4 flex flex-wrap justify-center gap-3 transition-opacity duration-1000 ${introPhase >= 1 ? 'opacity-90' : 'opacity-0'}`}>
              <span className="stt-handwritten rotate-[-4deg] rounded-lg bg-amber-100/10 px-3 py-1 text-lg text-amber-200 backdrop-blur-sm">
                "I never told you why I left..."
              </span>
              <span className="stt-handwritten rotate-[3deg] rounded-lg bg-pink-500/15 px-3 py-1 text-lg text-pink-200 backdrop-blur-sm">
                "Everyone at table 4 has a secret"
              </span>
            </div>

            <h1
              className={`stt-serif text-5xl font-bold tracking-tight text-[#fff1dc] drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)] transition-all duration-1000 sm:text-7xl ${
                introPhase >= 1 ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
              }`}
            >
              Spill the Tea
            </h1>

            <p
              className={`mt-4 max-w-lg text-lg text-purple-100/90 transition-all duration-1000 sm:text-xl ${
                introPhase >= 2 ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
              }`}
            >
              Everyone has a story. What&apos;s yours?
            </p>

            <div
              className={`mt-8 flex flex-wrap items-center justify-center gap-4 transition-all duration-1000 ${
                introPhase >= 2 ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0 pointer-events-none'
              }`}
            >
              <button
                onClick={() => {
                  soundEngine.playSfx('cup');
                  onIntroComplete();
                }}
                className="flex items-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-amber-500 px-7 py-3.5 text-sm font-bold text-white shadow-[0_0_25px_rgba(255,61,154,0.5)] transition hover:scale-105"
              >
                <Coffee className="h-4 w-4" /> Enter the Café
              </button>
              <button
                onClick={() => {
                  soundEngine.playSfx('paper');
                  onIntroComplete();
                  onOpenComposer();
                }}
                className="flex items-center gap-2 rounded-full border border-amber-300/50 bg-black/50 px-7 py-3.5 text-sm font-semibold text-amber-200 backdrop-blur-md transition hover:bg-amber-400/20"
              >
                <Sparkles className="h-4 w-4" /> Spill Your Tea
              </button>
            </div>
          </div>

          <div className="text-xs text-purple-200/60">
            Interactive 3D Café • Anonymous Confessions • Disappearing Notes
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 8. REACTION BAR WITH BESPOKE MICRO-ANIMATIONS
// ============================================================================
function ReactionBar({ reactions = {}, myReaction, onReact, compact = false }) {
  const [burst, setBurst] = useState(null);
  const [expanded, setExpanded] = useState(false);

  const handleTap = (r) => {
    soundEngine.playSfx('pop');
    setBurst({ id: r.id, emoji: r.emoji, key: Date.now() });
    onReact(r.id);
    setTimeout(() => setBurst(null), 700);
  };

  const list = compact && !expanded ? REACTIONS.slice(0, 6) : REACTIONS;

  return (
    <div className="relative">
      {burst && (
        <div key={burst.key} className="pointer-events-none absolute -top-8 left-4 z-20 flex gap-1 text-xl stt-reaction-burst">
          <span>{burst.emoji}</span>
          <span className="text-sm opacity-80">{burst.emoji}</span>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        {list.map((r) => {
          const count = reactions[r.id] || 0;
          const active = myReaction === r.id;
          return (
            <button
              key={r.id}
              onClick={() => handleTap(r)}
              title={r.label}
              className={`flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition active:scale-95 ${
                active
                  ? 'border-pink-400 bg-pink-500/25 text-white shadow-[0_0_12px_rgba(255,61,154,0.35)]'
                  : 'border-white/10 bg-white/5 text-white/80 hover:border-white/25 hover:bg-white/10'
              }`}
            >
              <span>{r.emoji}</span>
              {count > 0 && <span className="font-semibold tabular-nums">{count}</span>}
            </button>
          );
        })}
        {compact && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-white/70 hover:bg-white/10"
          >
            {expanded ? 'Less' : '+6'}
          </button>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 9. INTERACTIVE POLL WIDGET
// ============================================================================
function PollWidget({ poll, userId, onVote, expired }) {
  if (!poll) return null;
  const votes = poll.votes || {};
  const myVote = votes[userId];
  const hasVoted = myVote !== undefined;
  const totalVotes = Object.keys(votes).length;
  const showResults = hasVoted || poll.showBeforeVote || expired;

  const counts = poll.options.map((_, idx) => Object.values(votes).filter((v) => v === idx).length);

  return (
    <div className="mt-3 rounded-xl border border-amber-400/20 bg-black/30 p-3.5">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5 font-semibold text-amber-300">
          <BarChart2 className="h-3.5 w-3.5" /> {poll.type || 'Poll'}
        </span>
        <span className="text-white/60">{totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}</span>
      </div>
      <p className="mb-3 text-sm font-medium text-white">{poll.question}</p>
      <div className="space-y-2">
        {poll.options.map((opt, idx) => {
          const pct = totalVotes > 0 ? Math.round((counts[idx] / totalVotes) * 100) : 0;
          const isMine = myVote === idx;
          return (
            <button
              key={idx}
              disabled={hasVoted || expired}
              onClick={() => { soundEngine.playSfx('pop'); onVote(idx); }}
              className={`relative w-full overflow-hidden rounded-lg border px-3 py-2.5 text-left text-xs transition ${
                isMine
                  ? 'border-pink-400 bg-pink-500/20 text-white'
                  : 'border-white/15 bg-white/5 text-white/90 hover:border-amber-300/40 disabled:cursor-default'
              }`}
            >
              {showResults && (
                <div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-pink-500/35 to-amber-500/25 transition-all duration-700"
                  style={{ width: `${pct}%` }}
                />
              )}
              <div className="relative z-10 flex items-center justify-between gap-2">
                <span className="font-medium">{opt}</span>
                {showResults && <span className="font-bold tabular-nums">{pct}%</span>}
              </div>
            </button>
          );
        })}
      </div>
      {!showResults && (
        <p className="mt-2 text-[11px] text-white/50">Vote to reveal live results</p>
      )}
    </div>
  );
}

// ============================================================================
// 10. STICKER PICKER MODAL (60 STICKERS, SEARCH, FAVORITES, RECENT)
// ============================================================================
function StickerPickerModal({
  open, onClose, onSelect, favoriteStickers, onToggleFavorite, recentStickers
}) {
  const [tab, setTab] = useState('All');
  const [query, setQuery] = useState('');

  if (!open) return null;

  const filtered = STICKERS.filter((s) => {
    if (query.trim()) {
      const q = query.toLowerCase();
      return s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q);
    }
    if (tab === 'Favorites') return favoriteStickers.includes(s.id);
    if (tab === 'Recent') return recentStickers.includes(s.id);
    if (tab === 'All') return true;
    return s.category === tab;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[82vh] w-full max-w-2xl flex-col rounded-t-3xl border border-white/15 bg-[#1a112b] p-4 shadow-2xl sm:rounded-3xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="stt-serif text-lg font-bold text-white">Animated Sticker Library (60)</h3>
          <button onClick={onClose} className="rounded-full p-2 text-white/70 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative mb-3">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/40" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search 60 original stickers..."
            className="w-full rounded-xl border border-white/15 bg-black/30 py-2 pr-3 pl-9 text-sm text-white placeholder-white/40 focus:border-pink-400 focus:outline-none"
          />
        </div>

        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
          {['All', 'Favorites', 'Recent', ...STICKER_CATEGORIES].map((c) => (
            <button
              key={c}
              onClick={() => { setTab(c); setQuery(''); }}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                tab === c ? 'bg-pink-500 text-white' : 'bg-white/5 text-white/70 hover:bg-white/10'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="grid flex-1 grid-cols-3 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-5">
          {filtered.map((s) => {
            const isFav = favoriteStickers.includes(s.id);
            return (
              <div
                key={s.id}
                className="group relative flex flex-col items-center rounded-xl border border-white/10 bg-white/5 p-2.5 transition hover:border-pink-400/50 hover:bg-white/10"
              >
                <button
                  onClick={() => onToggleFavorite(s.id)}
                  className="absolute top-1.5 right-1.5 text-white/40 hover:text-amber-400"
                  title="Favorite"
                >
                  <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                </button>
                <button
                  onClick={() => { onSelect(s.id); onClose(); }}
                  className="flex flex-col items-center"
                >
                  <StickerDisplay stickerId={s.id} size={50} />
                  <span className="mt-1 text-center text-[11px] font-medium text-white/85">{s.name}</span>
                </button>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="col-span-full py-10 text-center text-sm text-white/50">
              No stickers found in this filter.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 11. REAL-TIME THREADED COMMENTS (NESTED, COLLAPSIBLE, PER-THREAD ALIAS)
// ============================================================================
function CommentSection({
  post, userId, onAddComment, onEditComment, onDeleteComment, onReactComment, onReport,
  favoriteStickers, onToggleFavoriteSticker, recentStickers
}) {
  const [sort, setSort] = useState('newest');
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [stickerId, setStickerId] = useState(null);
  const [showStickers, setShowStickers] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [collapsed, setCollapsed] = useState({});

  const comments = post.comments || [];
  const topLevel = useMemo(() => {
    const roots = comments.filter((c) => !c.parentId);
    if (sort === 'popular') {
      return [...roots].sort((a, b) => {
        const ra = Object.values(a.reactions || {}).reduce((x, y) => x + y, 0);
        const rb = Object.values(b.reactions || {}).reduce((x, y) => x + y, 0);
        return rb - ra;
      });
    }
    return [...roots].sort((a, b) => b.createdAt - a.createdAt);
  }, [comments, sort]);

  const [submittingComment, setSubmittingComment] = useState(false);
  const submit = async () => {
    if ((!text.trim() && !stickerId) || submittingComment) return;
    setSubmittingComment(true);
    const saved = await onAddComment(post.id, text.trim(), replyTo, stickerId);
    setSubmittingComment(false);
    if (!saved) return;
    setText('');
    setReplyTo(null);
    setStickerId(null);
  };

  const renderComment = (c, depth = 0) => {
    const replies = comments.filter((r) => r.parentId === c.id);
    const alias = getThreadAlias(post.id, c.authorId, post.authorId);
    const isMine = c.authorId === userId;
    const isCollapsed = collapsed[c.id];

    return (
      <div key={c.id} className={`${depth > 0 ? 'ml-2 border-l border-white/10 pl-2 sm:ml-5 sm:pl-3' : ''} mt-3`}>
        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AbstractAvatar seed={alias} color={c.authorId === post.authorId ? '#ffb347' : '#ff3d9a'} size={24} />
              <span className="text-xs font-semibold text-white/90">{alias}</span>
              {c.authorId === post.authorId && (
                <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">OP</span>
              )}
            </div>
            <div className="flex items-center gap-1">
              {isMine && (
                <>
                  <button
                    onClick={() => { setEditingId(c.id); setEditText(c.text); }}
                    className="rounded p-1 text-white/50 hover:text-white"
                    title="Edit"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => onDeleteComment(post.id, c.id)}
                    className="rounded p-1 text-white/50 hover:text-rose-400"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
              <button
                onClick={() => onReport({ type: 'comment', postId: post.id, commentId: c.id, snippet: c.text })}
                className="rounded p-1 text-white/40 hover:text-amber-300"
                title="Report comment"
              >
                <Flag className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {editingId === c.id ? (
            <div className="mt-2 flex gap-2">
              <input
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                className="flex-1 rounded-lg border border-white/20 bg-black/40 px-2.5 py-1.5 text-xs text-white"
              />
              <button
                onClick={async () => { if (await onEditComment(post.id, c.id, editText)) setEditingId(null); }}
                className="rounded-lg bg-pink-500 px-3 py-1 text-xs font-semibold text-white"
              >
                Save
              </button>
            </div>
          ) : (
            <>
              {c.text && <p className="mt-1.5 text-sm text-white/85">{c.text}</p>}
              {c.stickerId && <div className="mt-2"><StickerDisplay stickerId={c.stickerId} size={48} /></div>}
            </>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-white/60">
            <button onClick={() => onReactComment(post.id, c.id, 'love')} className="hover:text-pink-300">
              ❤️ {c.reactions?.love || 0}
            </button>
            <button onClick={() => onReactComment(post.id, c.id, 'laugh')} className="hover:text-amber-300">
              😂 {c.reactions?.laugh || 0}
            </button>
            <button onClick={() => setReplyTo(c.id)} className="hover:text-white">
              Reply
            </button>
            {replies.length > 0 && (
              <button
                onClick={() => setCollapsed((prev) => ({ ...prev, [c.id]: !prev[c.id] }))}
                className="text-amber-300/80 hover:text-amber-200"
              >
                {isCollapsed ? `Show ${replies.length} replies` : `Hide replies`}
              </button>
            )}
          </div>
        </div>

        {!isCollapsed && replies.map((r) => renderComment(r, depth + 1))}
      </div>
    );
  };

  return (
    <div className="mt-4 border-t border-white/10 pt-4">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-sm font-semibold text-white">Conversation ({comments.length})</h4>
        <div className="flex gap-1 text-xs">
          <button
            onClick={() => setSort('newest')}
            className={`rounded-full px-2.5 py-1 ${sort === 'newest' ? 'bg-pink-500/30 text-white' : 'text-white/60'}`}
          >
            Newest
          </button>
          <button
            onClick={() => setSort('popular')}
            className={`rounded-full px-2.5 py-1 ${sort === 'popular' ? 'bg-pink-500/30 text-white' : 'text-white/60'}`}
          >
            Most Popular
          </button>
        </div>
      </div>

      {/* Composer */}
      <div className="rounded-xl border border-white/15 bg-black/30 p-2.5">
        {replyTo && (
          <div className="mb-1.5 flex items-center justify-between text-xs text-amber-300">
            <span>Replying to thread...</span>
            <button onClick={() => setReplyTo(null)} className="text-white/60 hover:text-white">Cancel</button>
          </div>
        )}
        {stickerId && (
          <div className="mb-2 flex items-center gap-2">
            <StickerDisplay stickerId={stickerId} size={42} />
            <button onClick={() => setStickerId(null)} className="text-xs text-rose-300">Remove</button>
          </div>
        )}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowStickers(true)}
            className="rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-amber-300"
            title="Add sticker"
          >
            <Smile className="h-4 w-4" />
          </button>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder="Write an anonymous reply..."
            className="flex-1 bg-transparent text-sm text-white placeholder-white/40 focus:outline-none"
          />
          <button
            onClick={submit}
            className="rounded-lg bg-pink-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-pink-400"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-2 max-h-72 overflow-y-auto pr-1">
        {topLevel.length === 0 ? (
          <p className="py-4 text-center text-xs text-white/50">No replies yet. Start the conversation.</p>
        ) : (
          topLevel.map((c) => renderComment(c, 0))
        )}
      </div>

      <StickerPickerModal
        open={showStickers}
        onClose={() => setShowStickers(false)}
        onSelect={setStickerId}
        favoriteStickers={favoriteStickers}
        onToggleFavorite={onToggleFavoriteSticker}
        recentStickers={recentStickers}
      />
    </div>
  );
}

// ============================================================================
// 12. CONFESSION CARD (WITH LIVE COUNTDOWN & EXPIRATION DESATURATION)
// ============================================================================
function ConfessionCard({
  post, now, userId, isBookmarked, onBookmark, onReact, onVote, onOpenDetail,
  onReport, onBlockUser, onDeletePost, onEditPost
}) {
  const remainingMs = Math.max(0, post.expiresAt - now);
  const totalMs = (post.lifetimeHours || 24) * 3600000;
  const ratio = Math.min(1, remainingMs / totalMs);
  const endingSoon = remainingMs < 3600000; // < 1 hour
  const desaturate = ratio < 0.25 ? Math.round((1 - ratio / 0.25) * 65) : 0;
  const edgeOpacity = ratio < 0.15 ? 0.72 + (ratio / 0.15) * 0.28 : 1;

  const isMine = post.authorId === userId;
  const myReaction = post.userReactions?.[userId];

  return (
    <article
      style={{ filter: `saturate(${100 - desaturate}%)`, opacity: edgeOpacity }}
      className="group relative rounded-2xl border border-white/12 bg-black/35 p-4 shadow-lg backdrop-blur-md transition hover:border-amber-400/35"
    >
      {/* Top Meta */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <AbstractAvatar seed={post.authorName} color={post.authorColor || '#ff3d9a'} size={36} />
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-semibold text-white">{post.authorName}</span>
              {post.authorDrink && (
                <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] text-amber-200">
                  ☕ {post.authorDrink}
                </span>
              )}
              {post.isDemoSample && (
                <span className="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-medium text-cyan-200">
                  Demo Sample
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-white/55">
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-white/80">{post.category}</span>
              <span className={`flex items-center gap-1 font-medium ${endingSoon ? 'animate-pulse text-rose-300' : 'text-amber-200/80'}`}>
                <Clock className="h-3 w-3" /> {formatRemaining(post.expiresAt, now)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => onBookmark(post.id)}
            className={`rounded-lg p-2 transition ${isBookmarked ? 'text-amber-400' : 'text-white/50 hover:bg-white/10 hover:text-white'}`}
            title="Save confession"
          >
            <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-amber-400' : ''}`} />
          </button>
          {isMine ? (
            <>
              <button onClick={() => onEditPost(post)} className="rounded-lg p-2 text-white/50 hover:bg-white/10 hover:text-white" title="Edit">
                <Edit3 className="h-4 w-4" />
              </button>
              <button onClick={() => onDeletePost(post.id)} className="rounded-lg p-2 text-white/50 hover:bg-white/10 hover:text-rose-400" title="Delete">
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          ) : (
            <button
              onClick={() => onReport({ type: 'post', postId: post.id, authorId: post.authorId, snippet: post.text })}
              className="rounded-lg p-2 text-white/40 hover:bg-white/10 hover:text-amber-300"
              title="Report or Block"
            >
              <Flag className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div onClick={() => onOpenDetail(post.id)} className="mt-3 cursor-pointer">
        <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-white/92">{post.text}</p>
        {post.imageData && (
          <img
            src={post.imageData}
            alt="Confession attachment"
            className="mt-3 max-h-64 w-full rounded-xl border border-white/10 object-cover"
          />
        )}
        {post.stickerId && (
          <div className="mt-3">
            <StickerDisplay stickerId={post.stickerId} size={62} />
          </div>
        )}
      </div>

      {/* Poll */}
      {post.poll && (
        <PollWidget
          poll={post.poll}
          userId={userId}
          onVote={(optIdx) => onVote(post.id, optIdx)}
          expired={remainingMs <= 0}
        />
      )}

      {/* Reactions + Comments trigger */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
        <ReactionBar
          reactions={post.reactions}
          myReaction={myReaction}
          onReact={(rId) => onReact(post.id, rId)}
          compact
        />
        <button
          onClick={() => onOpenDetail(post.id)}
          className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/80 hover:border-pink-400/40 hover:text-white"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          {(post.comments || []).length}
        </button>
      </div>
    </article>
  );
}

// ============================================================================
// 13. SPILL YOUR TEA COMPOSER (CINEMATIC NOTEBOOK + FAST ACCESSIBLE MODE)
// ============================================================================
function ComposerModal({
  open, onClose, onPublish, editingPost, initialPrompt,
  drafts, onSaveDraft, onLoadDraft, onDeleteDraft,
  favoriteStickers, onToggleFavoriteSticker, recentStickers,
  rateLimitSeconds
}) {
  const [fastMode, setFastMode] = useState(false);
  const [text, setText] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [mood, setMood] = useState(MOODS[0].id);
  const [lifetimeHours, setLifetimeHours] = useState(24);
  const [stickerId, setStickerId] = useState(null);
  const [imageData, setImageData] = useState(null);
  const [imageError, setImageError] = useState('');
  const [includePoll, setIncludePoll] = useState(false);
  const [pollType, setPollType] = useState(POLL_TYPES[0]);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['Yes', 'No']);
  const [showBeforeVote, setShowBeforeVote] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [showStickers, setShowStickers] = useState(false);
  const [safetyWarnings, setSafetyWarnings] = useState([]);
  const [folding, setFolding] = useState(false);

  useEffect(() => {
    if (editingPost) {
      setText(editingPost.text || '');
      setCategory(editingPost.category || CATEGORIES[0]);
      setMood(editingPost.mood || MOODS[0].id);
      setLifetimeHours(editingPost.lifetimeHours || 24);
      setStickerId(editingPost.stickerId || null);
      setImageData(editingPost.imageData || null);
      setIncludePoll(Boolean(editingPost.poll));
      setPollType(editingPost.poll?.type || POLL_TYPES[0]);
      setPollQuestion(editingPost.poll?.question || '');
      setPollOptions(editingPost.poll?.options || ['Yes','No']);
      setShowBeforeVote(Boolean(editingPost.poll?.showBeforeVote));
    } else if (initialPrompt) {
      setText(`"${initialPrompt}"\n\n`);
    } else {
      setText('');
      setStickerId(null);
      setImageData(null);
      setIncludePoll(false);
      setPollQuestion('');
      setPollOptions(['Yes', 'No']);
    }
    setPreviewMode(false);
    setSafetyWarnings([]);
    setFolding(false);
  }, [editingPost, initialPrompt, open]);

  if (!open) return null;

  const handleImageUpload = (e) => {
    setImageError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setImageError('Only JPG, PNG, WebP, or GIF images are allowed.');
      return;
    }
    if (file.size > (isFirebaseConfigured ? 100 : 500) * 1024) {
      setImageError(isFirebaseConfigured ? 'Live images must be under 100 KB.' : 'Image must be under 500 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImageData(reader.result);
    reader.readAsDataURL(file);
  };

  const attemptPublish = async (bypassWarning = false) => {
    if (!text.trim() || rateLimitSeconds > 0 || folding) return;
    const warnings = detectSafetyWarnings(text);
    if (warnings.length > 0 && !bypassWarning) {
      setSafetyWarnings(warnings);
      return;
    }
    const payload = {
      text: text.trim().slice(0, 1000),
      category,
      mood,
      lifetimeHours: (isFirebaseConfigured && editingPost) ? editingPost.lifetimeHours : lifetimeHours,
      stickerId,
      imageData,
      poll: (isFirebaseConfigured && editingPost) ? editingPost.poll : includePoll && pollQuestion.trim()
        ? {
            type: pollType,
            question: pollQuestion.trim(),
            options: pollOptions.map((o) => o.trim()).filter(Boolean).slice(0, 4),
            showBeforeVote,
            votes: {}
          }
        : null
    };

    setFolding(true);
    if (!fastMode && !editingPost) soundEngine.playSfx('paper');
    const saved = await onPublish(payload, editingPost?.id);
    setFolding(false);
    if (saved) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-md sm:items-center sm:p-4">
      <div
        className={`flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-amber-400/25 shadow-2xl transition-all duration-500 sm:rounded-3xl ${
          folding ? 'scale-[0.98] opacity-80 pointer-events-none' : 'scale-100 opacity-100'
        } ${fastMode ? 'bg-[#171124]' : 'bg-gradient-to-b from-[#241633] to-[#160f21]'}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h3 className="stt-serif text-lg font-bold text-white">
              {editingPost ? 'Edit Your Confession' : 'Spill Your Tea'}
            </h3>
            <p className="text-[11px] text-amber-200/75">
              {fastMode ? 'Fast Accessible Composer' : 'Private Booth Notebook'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setFastMode(!fastMode)}
              className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-white/80 hover:bg-white/10"
            >
              {fastMode ? 'Notebook Mode' : 'Fast Mode'}
            </button>
            <button onClick={onClose} className="rounded-full p-2 text-white/70 hover:bg-white/10">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Safety Warning Banner */}
          {safetyWarnings.length > 0 && (
            <div className="rounded-xl border border-rose-400/50 bg-rose-500/15 p-3.5 text-xs text-rose-100">
              <div className="flex items-center gap-2 font-bold text-rose-200">
                <AlertTriangle className="h-4 w-4" /> Privacy & Safety Check
              </div>
              <ul className="mt-1 list-disc pl-5 space-y-0.5">
                {safetyWarnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
              <p className="mt-1.5 text-white/80">
                Please avoid posting personal identifying info or harassment. Edit your note or confirm if this is safe.
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  onClick={() => setSafetyWarnings([])}
                  className="rounded-lg bg-white/15 px-3 py-1.5 font-semibold text-white"
                >
                  Edit Note
                </button>
                <button
                  onClick={() => attemptPublish(true)}
                  className="rounded-lg bg-rose-500 px-3 py-1.5 font-semibold text-white"
                >
                  Publish Anyway
                </button>
              </div>
            </div>
          )}

          {previewMode ? (
            <div className="rounded-2xl border border-amber-300/30 bg-black/40 p-5">
              <div className="mb-2 flex items-center gap-2 text-xs text-amber-300">
                <span>{category}</span> • <span>Expires in {lifetimeHours}h</span>
              </div>
              <p className="whitespace-pre-wrap text-base text-white">{text || 'Nothing written yet...'}</p>
              {imageData && <img src={imageData} alt="Preview" className="mt-3 max-h-52 rounded-xl object-cover" />}
              {stickerId && <div className="mt-3"><StickerDisplay stickerId={stickerId} size={64} /></div>}
            </div>
          ) : (
            <>
              {/* Notebook Textarea */}
              <div
                className={`rounded-2xl border p-4 ${
                  fastMode
                    ? 'border-white/15 bg-black/30'
                    : 'border-amber-200/30 bg-[#fdf6e3]/[0.07] shadow-inner'
                }`}
              >
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value.slice(0, 1000))}
                  rows={5}
                  placeholder="Write your confession, secret, or late-night thought..."
                  className={`w-full resize-none bg-transparent text-white placeholder-white/40 focus:outline-none ${
                    fastMode ? 'text-sm' : 'stt-handwritten text-xl leading-relaxed'
                  }`}
                />
                <div className="mt-2 flex items-center justify-between text-[11px] text-white/50">
                  <span>{text.length} / 1000 characters</span>
                  <button
                    onClick={() => {
                      if (text.trim()) {
                        onSaveDraft({ text, category, mood, lifetimeHours });
                      }
                    }}
                    className="text-amber-300 hover:underline"
                  >
                    Save as Draft
                  </button>
                </div>
              </div>

              {/* Category & Lifetime */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-white/70">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white focus:border-pink-400 focus:outline-none"
                  >
                    {CATEGORIES.map((c) => <option key={c} value={c} className="bg-[#1a112b]">{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-white/70">Disappears After</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {LIFETIMES.map((l) => (
                      <button
                        key={l.hours}
                        disabled={isFirebaseConfigured && !!editingPost} onClick={() => setLifetimeHours(l.hours)}
                        className={`rounded-lg border py-2 text-xs font-semibold transition ${
                          lifetimeHours === l.hours
                            ? 'border-pink-400 bg-pink-500/25 text-white'
                            : 'border-white/10 bg-white/5 text-white/70'
                        }`}
                      >
                        {l.hours}h
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Mood */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-white/70">Mood</label>
                <div className="flex flex-wrap gap-1.5">
                  {MOODS.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setMood(m.id)}
                      className={`rounded-full border px-3 py-1 text-xs transition ${
                        mood === m.id
                          ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                          : 'border-white/10 bg-white/5 text-white/70'
                      }`}
                    >
                      {m.emoji} {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Attachments Row */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setShowStickers(true)}
                  className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white/85 hover:bg-white/10"
                >
                  <Smile className="h-4 w-4 text-amber-300" /> {stickerId ? 'Change Sticker' : 'Add Sticker'}
                </button>
                <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white/85 hover:bg-white/10">
                  <ImageIcon className="h-4 w-4 text-pink-300" /> Add Image
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                </label>
                <button
                  disabled={isFirebaseConfigured && !!editingPost} onClick={() => setIncludePoll(!includePoll)}
                  className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition ${
                    includePoll
                      ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                      : 'border-white/15 bg-white/5 text-white/85'
                  }`}
                >
                  <BarChart2 className="h-4 w-4" /> {includePoll ? 'Remove Poll' : 'Add Poll'}
                </button>
              </div>

              {imageError && <p className="text-xs text-rose-400">{imageError}</p>}

              {stickerId && (
                <div className="flex items-center gap-3 rounded-xl bg-white/5 p-2.5">
                  <StickerDisplay stickerId={stickerId} size={48} />
                  <button onClick={() => setStickerId(null)} className="text-xs text-rose-300">Remove sticker</button>
                </div>
              )}

              {imageData && (
                <div className="relative inline-block">
                  <img src={imageData} alt="Upload" className="max-h-36 rounded-xl border border-white/15" />
                  <button
                    onClick={() => setImageData(null)}
                    className="absolute top-1.5 right-1.5 rounded-full bg-black/70 p-1 text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Poll Builder */}
              {isFirebaseConfigured && editingPost && <p className="text-[11px] text-amber-200/80">Poll options and expiry cannot change once published.</p>}
              {includePoll && (
                <fieldset disabled={isFirebaseConfigured && !!editingPost} className="space-y-2.5 rounded-xl border border-amber-400/25 bg-black/30 p-3.5">
                  <select
                    value={pollType}
                    onChange={(e) => setPollType(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white"
                  >
                    {POLL_TYPES.map((pt) => <option key={pt} value={pt} className="bg-[#1a112b]">{pt}</option>)}
                  </select>
                  <input
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Ask the café a question..."
                    className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                  />
                  {pollOptions.map((opt, i) => (
                    <div key={i} className="flex gap-2">
                      <input
                        value={opt}
                        onChange={(e) => {
                          const next = [...pollOptions];
                          next[i] = e.target.value;
                          setPollOptions(next);
                        }}
                        placeholder={`Option ${i + 1}`}
                        className="flex-1 rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 text-xs text-white"
                      />
                      {pollOptions.length > 2 && (
                        <button
                          onClick={() => setPollOptions(pollOptions.filter((_, idx) => idx !== i))}
                          className="text-rose-400"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  <div className="flex items-center justify-between pt-1">
                    {pollOptions.length < 4 && (
                      <button
                        onClick={() => setPollOptions([...pollOptions, ''])}
                        className="text-xs text-amber-300 hover:underline"
                      >
                        + Add Option
                      </button>
                    )}
                    <label className="flex items-center gap-1.5 text-xs text-white/75">
                      <input
                        type="checkbox"
                        checked={showBeforeVote}
                        onChange={(e) => setShowBeforeVote(e.target.checked)}
                      />
                      Show results before voting
                    </label>
                  </div>
                </fieldset>
              )}

              {/* Drafts Quick List */}
              {drafts.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <p className="mb-1.5 text-xs font-semibold text-white/70">Saved Drafts ({drafts.length})</p>
                  <div className="space-y-1.5">
                    {drafts.map((d) => (
                      <div key={d.id} className="flex items-center justify-between text-xs">
                        <button
                          onClick={() => {
                            setText(d.text);
                            setCategory(d.category);
                            setLifetimeHours(d.lifetimeHours);
                            onLoadDraft(d.id);
                          }}
                          className="truncate text-left text-amber-200 hover:underline"
                        >
                          {d.text.slice(0, 48)}...
                        </button>
                        <button onClick={() => onDeleteDraft(d.id)} className="ml-2 text-white/40 hover:text-rose-400">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/10 px-5 py-3.5">
          <button
            onClick={() => setPreviewMode(!previewMode)}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-semibold text-white/80 hover:bg-white/10"
          >
            {previewMode ? <Edit3 className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {previewMode ? 'Edit' : 'Preview'}
          </button>

          <button
            disabled={!text.trim() || rateLimitSeconds > 0}
            onClick={() => attemptPublish(false)}
            className="flex items-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-amber-500 px-6 py-2.5 text-xs font-bold text-white shadow-lg transition hover:scale-105 disabled:opacity-40"
          >
            <Sparkles className="h-4 w-4" />
            {rateLimitSeconds > 0
              ? `Wait ${rateLimitSeconds}s`
              : editingPost
              ? 'Save Changes'
              : 'Pin to Confession Wall'}
          </button>
        </div>
      </div>

      <StickerPickerModal
        open={showStickers}
        onClose={() => setShowStickers(false)}
        onSelect={setStickerId}
        favoriteStickers={favoriteStickers}
        onToggleFavorite={onToggleFavoriteSticker}
        recentStickers={recentStickers}
      />
    </div>
  );
}

// ============================================================================
// 14. MAIN APPLICATION
// ============================================================================
export default function App() {
  // Core UI & Navigation State
  const [showIntro, setShowIntro] = useState(true);
  const [themeKey, setThemeKey] = useLocalState('theme', 'midnight');
  const [activeStation, setActiveStation] = useState('overview');
  const [wallList, setWallList] = useState(false);
  const [activeView, setActiveView] = useState(null); // feed | wall | trending | polls | counter | rooms | mytea
  const [mobileFeedFirst, setMobileFeedFirst] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Auth & Anonymous Profile
  const [user, setUser] = useState(null);
  const [liveStatus, setLiveStatus] = useState('connecting');
  const [profile, setProfile] = useLocalState("profile", () => ({
    nickname: generateNickname(),
    avatarColor: AVATAR_COLORS[0],
    favoriteDrink: 'Pakistani Chai',
    mood: 'spilling',
    favoriteRooms: ['midnight', 'workplace'],
    favoriteStickers: ['tc1', 'dr1', 'ce5'],
    recentStickers: ['tc1'],
    followingTopics: ['Confessions', 'Workplace experiences'],
    blockedUsers: [],
    mutedThreads: [],
    notifPrefs: { replies: true, reactions: true, polls: true, moderation: true }
  }));

  // Social Data
  const [posts, setPosts] = useState(() => {
    if (isFirebaseConfigured) return [];
    const stored = readLocal('posts', null);
    if (!Array.isArray(stored)) return createDemoStarterPosts();
    const seeds = createDemoStarterPosts();
    const outdated = stored.some(p => p.isDemoSample && p.seedVersion !== 3);
    const migrated = outdated ? [...stored.filter(p => !p.isDemoSample), ...seeds] : stored;
    return migrated.filter(p => p.expiresAt > Date.now());
  });
  useEffect(() => {
    if (!isFirebaseConfigured) {
      try { localStorage.setItem(LOCAL_KEY + 'posts', JSON.stringify(posts)); }
      catch (error) { console.warn('Demo posts could not be saved:', error); }
    }
  }, [posts]);
  const [bookmarks, setBookmarks] = useLocalState("bookmarks", []);
  const [drafts, setDrafts] = useLocalState("drafts", []);
  const [notifications, setNotifications] = useLocalState("notifications", []);
  const [reports, setReports] = useLocalState("reports", []);

  // Feed Filters & Pagination
  const [feedFilter, setFeedFilter] = useState('latest');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedRoomId, setSelectedRoomId] = useState(null);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(10);
  const [swipeMode, setSwipeMode] = useState(false);
  const [swipeIndex, setSwipeIndex] = useState(0);

  // Modals & Drawers
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState(null);
  const [composerPrompt, setComposerPrompt] = useState(null);
  const [selectedPostId, setSelectedPostId] = useState(null);
  const [showSoundMixer, setShowSoundMixer] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [showModQueue, setShowModQueue] = useState(false);
  const [showGuidelines, setShowGuidelines] = useState(false);
  const [reportTarget, setReportTarget] = useState(null);
  const [reportReason, setReportReason] = useState('Harassment or hate speech');
  const [toast, setToast] = useState(null);

  // Tea Counter State
  const [drinkConfig, setDrinkConfig] = useState({
    drinkId: 'pakistani_chai',
    name: 'Pakistani Chai',
    color: '#c4864b',
    cupStyle: 'teacup',
    milk: 50,
    sugar: 2,
    topping: 'cinnamon',
    deco: 'gold_rim'
  });
  const [drinkPourTrigger, setDrinkPourTrigger] = useState(0);

  // Sound UI State
  const [muted, setMuted] = useState(true);
  const [volumes, setVolumes] = useState(soundEngine.volumes);

  // Timers: Live countdown & rate-limit
  const [now, setNow] = useState(Date.now());
  const [rateLimitSeconds, setRateLimitSeconds] = useState(0);

  const theme = THEMES[themeKey] || THEMES.midnight;
  const userId = user?.uid || 'local-demo-user';
  const postRef = id => livePostRef(firebaseDb, id);
  const dailyPrompt = DAILY_PROMPTS[new Date().getDate() % DAILY_PROMPTS.length];

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  // Load Google Fonts & Custom CSS Animations
  useEffect(() => {
    if (!document.getElementById('stt-fonts')) {
      const link = document.createElement('link');
      link.id = 'stt-fonts';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap';
      document.head.appendChild(link);
    }
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.matches) setReducedMotion(true);
  }, []);

  // Debounced Search
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim().toLowerCase()), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  // 1-second ticker for live expiration countdowns & rate limit
  useEffect(() => {
    const interval = setInterval(() => {
      const t = Date.now();
      setNow(t);
      setRateLimitSeconds((s) => (s > 0 ? s - 1 : 0));
      // Immediately prune expired posts from local state
      setPosts((prev) => prev.some(p => p.expiresAt <= t) ? prev.filter(p => p.expiresAt > t) : prev);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Wait for persisted anonymous identity before subscribing.
  useEffect(() => {
    if (!isFirebaseConfigured || !firebaseAuth) {
      setUser({ uid: 'local-demo-user', isAnonymous: true });
      return;
    }
    let signingIn = false;
    const unsub = onAuthStateChanged(firebaseAuth, (u) => {
      setUser(u);
      if (!u && !signingIn) {
        signingIn = true;
        signInAnonymously(firebaseAuth).catch(err => {
          console.warn('Authentication failed:', err);
          setLiveStatus('error');
          showToast('Live sign-in failed. Reload to try again.');
        }).finally(() => { signingIn = false; });
      }
    });
    return unsub;
  }, [showToast]);

  // Keep the feed real-time and only request active, bounded collections.
  // Refresh the expiry cutoff before it reaches server time.
  useEffect(() => {
    if (!isFirebaseConfigured || !firebaseDb || !user) return;
    let stopped = false, feedUnsub = null;
    const commentListeners = new Map(), commentCache = new Map();
    let rawPosts = [];
    function renderFeed() {
      if (stopped) return;
      setPosts(rawPosts.filter(p => p.expiresAt > Date.now()).map(p => ({
        ...hydrateReactions(p), comments: commentCache.get(p.id) || []
      })).sort((a,b) => b.createdAt-a.createdAt));
    }
    function syncComments() {
      const currentIds = new Set(rawPosts.map(p => p.id));
      for (const [id, unsubscribe] of commentListeners) {
        if (!currentIds.has(id)) { unsubscribe(); commentListeners.delete(id); commentCache.delete(id); }
      }
      for (const p of rawPosts) {
        if (commentListeners.has(p.id)) continue;
        const unsub = onSnapshot(commentsQuery(firebaseDb, p.id), (snap) => {
          if (stopped) return;
          commentCache.set(p.id, normalizeComments(snap.docs.map(d => ({...d.data(), id:d.id}))));
          renderFeed();
        }, err => { console.warn('Comment subscription:', err); commentListeners.delete(p.id); });
        commentListeners.set(p.id, unsub);
      }
    }
    function subscribe() {
      feedUnsub?.();
      feedUnsub = onSnapshot(liveQuery(firebaseDb), {includeMetadataChanges:true}, snap => {
        if (stopped) return;
        setLiveStatus(snap.metadata.fromCache ? 'offline' : 'live');
        rawPosts = snap.docs.map(d => ({...d.data(), id:d.id}));
        syncComments(); renderFeed();
      }, err => { console.warn('Live feed error:', err); setLiveStatus('error'); });
    }
    subscribe();
    const refresh = setInterval(subscribe, 60000);
    const online = () => subscribe();
    window.addEventListener('online', online);
    return () => {
      stopped = true;
      clearInterval(refresh);
      window.removeEventListener('online', online);
      feedUnsub?.();
      for (const unsub of commentListeners.values()) unsub();
    };
  }, [user]);

  // Station & View Synchronization
  const navigateTo = (view, station = null) => {
    // Clicking the currently active tab in top nav toggles it closed to return to 3D Café
    if (!station && view === activeView && view !== 'wall') {
      setActiveView(null);
      return;
    }
    setActiveView(view);
    if (station) setActiveStation(station);
    else {
      const map = {
        feed: 'overview', wall: 'wall', trending: 'trending',
        polls: 'polls', counter: 'counter', rooms: 'lounge', mytea: 'booth'
      };
      setActiveStation(map[view] || 'overview');
    }
  };

  // Press Escape to close active overlay tab (when no nested modal is open)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (composerOpen || selectedPostId || reportTarget || showModQueue || showGuidelines || showSoundMixer || showThemePicker || showNotifs) {
        return;
      }
      if (activeView && activeView !== 'wall') {
        setActiveView(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, composerOpen, selectedPostId, reportTarget, showModQueue, showGuidelines, showSoundMixer, showThemePicker, showNotifs]);

  const handleSelect3DStation = (stationId) => {
    setActiveStation(stationId);
    if (stationId === 'booth') {
      setEditingPost(null);
      setComposerOpen(true);
    } else if (stationId === 'wall') setActiveView('wall');
    else if (stationId === 'trending') setActiveView('trending');
    else if (stationId === 'polls') setActiveView('polls');
    else if (stationId === 'counter') setActiveView('counter');
    else if (stationId === 'lounge') setActiveView('rooms');
  };

  // Demo mutations stay local; cloud actions use isolated, authorized fields/docs.
  const mutatePost = (postId, transform) => {
    setPosts(prev => prev.map(p => p.id === postId ? transform(p) : p));
    return true;
  };
  const liveAction = async (action, success) => {
    if (!user || liveStatus !== 'live') { showToast('Live connection unavailable. Please reconnect.'); return false; }
    try {
      await action();
      if (success) showToast(success);
      return true;
    } catch (error) {
      console.warn('Live action failed:', error);
      showToast(error.code === 'permission-denied' ? 'Not allowed, expired, or posting too quickly. Try again in 10 seconds.' : 'Your change was not saved. Please try again.');
      return false;
    }
  };

  const handlePublish = async (payload, editId = null) => {
    if (isFirebaseConfigured && (!user || liveStatus !== 'live')) { showToast('Please wait for the live connection.'); return false; }
    if (!payload.text?.trim()) return false;
    if (payload.poll && (payload.poll.options.length < 2 || payload.poll.options.some(o => o.length > 100) || payload.poll.question.length > 200)) {
      showToast('Polls need 2–4 options (100 characters each) and a question up to 200 characters.'); return false;
    }
    const ts = Date.now();
    if (editId) {
      const current = posts.find(p => p.id === editId);
      if (!current || current.authorId !== userId) { showToast('You can only edit your own note.'); return false; }
      if (isFirebaseConfigured) {
        const { text, category, mood, stickerId, imageData } = payload;
        return liveAction(() => updateDoc(postRef(editId), { text, category, mood, stickerId, imageData }), 'Confession updated.');
      }
      const updated = await mutatePost(editId, p => p.authorId !== userId ? p : ({
        ...p, ...payload,
        // Existing votes remain attached when options have not changed.
        poll: payload.poll && p.poll && JSON.stringify(payload.poll.options) === JSON.stringify(p.poll.options)
          ? { ...payload.poll, votes: p.poll.votes || {} } : payload.poll,
        expiresAt: p.createdAt + payload.lifetimeHours * 3600000
      }));
      if (updated) showToast('Confession updated.');
      return updated;
    }
    const matchedRoom = COMMUNITY_ROOMS.find(r => r.cat === payload.category)?.id || 'midnight';
    const newPost = {
      id: uniqueId('post'), authorId: userId, authorName: profile.nickname,
      authorColor: profile.avatarColor, authorDrink: profile.favoriteDrink,
      roomId: selectedRoomId || matchedRoom, ...payload,
      createdAt: ts, expiresAt: ts + payload.lifetimeHours * 3600000,
      reactions: {}, userReactions: {}, comments: []
    };
    try {
      if (isFirebaseConfigured) {
        await publishPost(firebaseDb, user.uid, newPost);
      } else setPosts(prev => [newPost, ...prev]);
      setRateLimitSeconds(10);
      showToast('Your note has been pinned to the Confession Wall!');
      return true;
    } catch (error) {
      console.warn('Publish failed:', error);
      showToast(error.code === 'permission-denied' ? 'Posting too quickly or invalid content. Wait 10 seconds and try again.' : 'Your note was not published. Please try again.');
      return false;
    }
  };

  const handleDeletePost = async postId => {
    const existing = posts.find(p => p.id === postId);
    if (!existing) return;
    if (isFirebaseConfigured && (!user || existing.authorId !== userId)) {
      showToast('Only the author can delete this live note.'); return;
    }
    try {
      if (isFirebaseConfigured) await deleteDoc(postRef(postId));
      else setPosts(prev => prev.filter(p => p.id !== postId));
      if (selectedPostId === postId) setSelectedPostId(null);
      showToast('Confession deleted.');
    } catch (error) { console.warn(error); showToast('Could not delete the note.'); }
  };

  const handleReact = (postId, reactionId) => isFirebaseConfigured
    ? liveAction(() => toggleLiveReaction(firebaseDb, postRef(postId), userId, reactionId))
    : mutatePost(postId, p => toggleReaction(p, reactionId, userId));

  const handleVote = async (postId, optionIdx) => {
    if (isFirebaseConfigured) return liveAction(() => voteLive(firebaseDb, postId, userId, optionIdx), 'Poll updated.');
    const saved = await mutatePost(postId, p => {
      if (!p.poll || p.poll.votes?.[userId] !== undefined || !Number.isInteger(optionIdx) ||
          optionIdx < 0 || optionIdx >= p.poll.options.length) return p;
      return { ...p, poll: { ...p.poll, votes: { ...(p.poll.votes || {}), [userId]: optionIdx } } };
    });
    if (saved) showToast('Poll updated.');
  };

  const handleAddComment = async (postId, text, parentId, stickerId) => {
    if (!text?.trim() && !stickerId) return;
    const newComment = {
      id: uniqueId('comment'), authorId: userId, text: (text || '').trim().slice(0, 1000),
      parentId: parentId || null, stickerId: stickerId || null, createdAt: Date.now(),
      reactions: {}, userReactions: {}
    };
    if (isFirebaseConfigured) return liveAction(() => publishComment(firebaseDb, userId, postId, newComment));
    return mutatePost(postId, p => ({...p, comments: [...(p.comments || []), newComment]}));
  };

  const handleEditComment = (postId, commentId, newText) => isFirebaseConfigured
    ? liveAction(() => updateDoc(commentRef(firebaseDb, postId, commentId), { text: newText.trim().slice(0,1000) }))
    : mutatePost(postId, p => ({
    ...p, comments: (p.comments || []).map(c => c.id === commentId && c.authorId === userId && newText.trim()
      ? { ...c, text: newText.trim().slice(0, 1000) } : c)
  }));

  const handleDeleteComment = (postId, commentId) => isFirebaseConfigured
    ? liveAction(() => deleteDoc(commentRef(firebaseDb, postId, commentId)))
    : mutatePost(postId, p => {
    const comments = p.comments || [];
    const target = comments.find(c => c.id === commentId);
    if (!target || (isFirebaseConfigured && target.authorId !== userId)) return p;
    // Keep replies to a removed comment readable as top-level comments.
    return { ...p, comments: comments.filter(c => c.id !== commentId).map(c =>
      c.parentId === commentId ? { ...c, parentId: null } : c) };
  });

  const handleReactComment = (postId, commentId, rKey) => isFirebaseConfigured
    ? liveAction(() => toggleLiveReaction(firebaseDb, commentRef(firebaseDb, postId, commentId), userId, rKey))
    : mutatePost(postId, p => ({
    ...p, comments: (p.comments || []).map(c => c.id === commentId ? toggleReaction(c, rKey, userId) : c)
  }));

  // Filtered & Sorted Active Posts
  const rankTime = Math.floor(now / 60000) * 60000;
  const activePosts = useMemo(() => {
    let list = posts.filter(
      (p) => !profile.blockedUsers.includes(p.authorId)
    );
    if (activeView === 'polls') list = list.filter((p) => !!p.poll);
    if (activeView === 'rooms' && selectedRoomId) {
      list = list.filter((p) => p.roomId === selectedRoomId);
    }
    if (selectedCategory !== 'All') {
      list = list.filter((p) => p.category === selectedCategory);
    }
    if (debouncedSearch) {
      list = list.filter(
        (p) =>
          (p.text || '').toLowerCase().includes(debouncedSearch) ||
          (p.category || '').toLowerCase().includes(debouncedSearch)
      );
    }

    if (feedFilter === 'trending') {
      list = [...list].sort((a, b) => computeTrendingScore(b, rankTime) - computeTrendingScore(a, rankTime));
    } else if (feedFilter === 'discussed') {
      list = [...list].sort((a, b) => (b.comments?.length || 0) - (a.comments?.length || 0));
    } else if (feedFilter === 'reacted') {
      const sum = (p) => Object.values(p.reactions || {}).reduce((x, y) => x + y, 0);
      list = [...list].sort((a, b) => sum(b) - sum(a));
    } else if (feedFilter === 'following') {
      list = list.filter((p) => profile.followingTopics.includes(p.category));
    } else if (feedFilter === 'ending') {
      list = [...list].sort((a, b) => a.expiresAt - b.expiresAt);
    } else {
      list = [...list].sort((a, b) => b.createdAt - a.createdAt);
    }
    return list;
  }, [posts, rankTime, profile.blockedUsers, profile.followingTopics, activeView, selectedRoomId, selectedCategory, debouncedSearch, feedFilter]);

  const selectedPost = useMemo(
    () => posts.find((p) => p.id === selectedPostId && p.expiresAt > now),
    [posts, selectedPostId, now]
  );

  // Sound toggle & Theme change
  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const handleVolumeChange = (key, val) => {
    setVolumes((prev) => ({ ...prev, [key]: val }));
    soundEngine.setVolume(key, val);
  };

  const handleThemeSelect = (key) => {
    setThemeKey(key);
    const preset = THEMES[key]?.soundPreset;
    if (preset && !muted) {
      Object.entries(preset).forEach(([k, v]) => handleVolumeChange(k, v));
    }
    setShowThemePicker(false);
    showToast(`Theme switched to ${THEMES[key].name}`);
  };

  // Pause 3D rendering when heavy modal is open or mobile feed-first mode is on
  const pause3D = mobileFeedFirst || composerOpen || showModQueue || showGuidelines;

  return (
    <div
      style={{
        backgroundColor: theme.bg,
        color: theme.text,
        '--stt-accent': theme.accent,
        '--stt-accent2': theme.accent2
      }}
      className="relative min-h-screen w-full overflow-x-hidden font-sans selection:bg-pink-500/40"
    >
      {/* Inline Scoped Styles for Typography & Micro-Animations */}
      <style>{`
        .stt-serif { font-family: 'Playfair Display', Georgia, serif; }
        .stt-handwritten { font-family: 'Caveat', cursive; }
        body { font-family: 'Plus Jakarta Sans', system-ui, sans-serif; }
        @keyframes sttFloat { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-5px)} }
        @keyframes sttBounce { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-8px)} }
        @keyframes sttWiggle { 0%,100%{transform:rotate(-5deg)} 50%{transform:rotate(5deg)} }
        @keyframes sttSpin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }
        @keyframes sttPulse { 0%,100%{transform:scale(1)} 50%{transform:scale(1.12)} }
        @keyframes sttShake { 0%,100%{transform:translateX(0)} 25%{transform:translateX(-3px)} 75%{transform:translateX(3px)} }
        @keyframes sttBurst { 0%{opacity:1;transform:translateY(0) scale(0.8)} 100%{opacity:0;transform:translateY(-28px) scale(1.4)} }
        .stt-anim-float { animation: sttFloat 2.8s ease-in-out infinite; }
        .stt-anim-bounce { animation: sttBounce 1.4s ease-in-out infinite; }
        .stt-anim-wiggle { animation: sttWiggle 1.6s ease-in-out infinite; }
        .stt-anim-spin { animation: sttSpin 7s linear infinite; }
        .stt-anim-pulse { animation: sttPulse 1.8s ease-in-out infinite; }
        .stt-anim-shake { animation: sttShake 0.6s ease-in-out infinite; }
        .stt-reaction-burst { animation: sttBurst 0.65s ease-out forwards; }
        button, input, textarea, select { touch-action: manipulation; }
        .stt-touch-controls { display: none; }
        @media (pointer:coarse), (max-width:767px) {
          .stt-desktop-move { display:none !important; }
          .stt-touch-controls { display:flex; flex-direction:column; align-items:center;
            position:fixed; z-index:20; left: max(14px, env(safe-area-inset-left)); bottom:calc(68px + env(safe-area-inset-bottom, 0px));
            pointer-events:none; user-select:none; -webkit-user-select:none; }
          .stt-joystick { position:relative; width:116px; height:116px; border-radius:50%;
            background:radial-gradient(circle, rgba(28,19,30,.60) 42%, rgba(32,23,36,.76) 72%, rgba(230,185,118,.2) 100%);
            border:1px solid rgba(241,201,146,.58); box-shadow:0 6px 25px rgba(0,0,0,.4), inset 0 0 0 6px rgba(255,255,255,.035);
            touch-action:none; overscroll-behavior:none; pointer-events:auto; -webkit-touch-callout:none; }
          .stt-joystick-center { position:absolute; inset:0; display:grid; place-items:center; pointer-events:none; }
          .stt-joystick-knob { display:block; width:44px; height:44px; border-radius:50%;
            background:linear-gradient(145deg,#f5d6a2,#b67b50); border:1px solid rgba(255,255,255,.55);
            box-shadow:0 4px 14px rgba(0,0,0,.5); will-change:transform; }
          .stt-joystick-mark { position:absolute; color:rgba(255,232,193,.58); font-size:11px; line-height:1; pointer-events:none; }
          .stt-joystick-up { top:10px; left:50%; transform:translateX(-50%); }
          .stt-joystick-down { bottom:10px; left:50%; transform:translateX(-50%); }
          .stt-joystick-left { left:10px; top:50%; transform:translateY(-50%); }
          .stt-joystick-right { right:10px; top:50%; transform:translateY(-50%); }
          .stt-joystick-label { margin-top:5px; font-size:10px; letter-spacing:.15em; color:#ffe2b7; text-shadow:0 1px 5px #000; }
          .stt-look-hint { position:fixed; right:max(16px, env(safe-area-inset-right)); bottom:calc(90px + env(safe-area-inset-bottom,0px));
            color:rgba(255,232,193,.78); font-size:11px; line-height:1.35; text-align:right;
            text-shadow:0 1px 8px #000; pointer-events:none; }
        }
        @media (pointer:coarse) and (max-height:480px) {
          .stt-joystick { width:95px; height:95px; }
          .stt-touch-controls { bottom:calc(58px + env(safe-area-inset-bottom,0px)); }
          .stt-look-hint { bottom:calc(73px + env(safe-area-inset-bottom,0px)); }
        }
        button:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible {
          outline: 2px solid #e6b778; outline-offset: 3px;
        }
        .stt-glass { box-shadow: 0 24px 80px rgba(0,0,0,.42); }
        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; scroll-behavior: auto !important; }
        }
      `}</style>

      {/* 3D Interactive Café Background */}
      {!mobileFeedFirst && (
        <Cafe3DCanvas
          themeKey={themeKey}
          showIntro={showIntro}
          onIntroComplete={(lite) => { setShowIntro(false); if (lite === true) { setMobileFeedFirst(true); setActiveView('feed'); } }}
          onOpenComposer={() => { setEditingPost(null); setComposerOpen(true); }}
          activeStation={activeStation}
          onSelectStation={handleSelect3DStation}
          posts={activePosts}
          onSelectNote={(id) => setSelectedPostId(id)}
          selectedNoteId={selectedPostId}
          drinkConfig={drinkConfig}
          drinkPourTrigger={drinkPourTrigger}
          paused={pause3D}
          reducedMotion={reducedMotion}
          freeExplore={!activeView}
          overlayOpen={Boolean(activeView && activeView !== 'wall') || composerOpen || Boolean(selectedPostId)}
        />
      )}

      {/* Main UI Shell (Visible after Intro) */}
      {!showIntro && (
        <div className="relative z-10 flex min-h-screen flex-col pointer-events-none">
          {/* Top Navigation Bar */}
          <header
            style={{ backgroundColor: theme.surface, borderColor: theme.border }}
            className="pointer-events-auto sticky top-0 z-30 flex flex-wrap items-center justify-between gap-1 border-b px-2 py-2 backdrop-blur-xl sm:gap-2 sm:px-5"
          >
            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={() => navigateTo('feed', 'overview')}
                className="flex items-center gap-2 text-left"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-amber-500 shadow-lg">
                  <Coffee className="h-4 w-4 text-white" />
                </div>
                <div>
                  <h1 className="stt-serif text-sm font-bold leading-none tracking-wide text-white sm:text-base">
                    SPILL THE TEA
                  </h1>
                  <span className="text-[10px] text-amber-200/80">
                    {isFirebaseConfigured ? (liveStatus === 'live' ? 'Live Café · Connected' : liveStatus === 'error' ? 'Live Café · Connection error' : liveStatus === 'offline' ? 'Live Café · Offline' : 'Connecting to Live Café…') : 'Local Demo Mode'}
                  </span>
                </div>
              </button>
            </div>

            {/* Desktop Station / Social Navigation */}
            <nav className="hidden items-center gap-0.5 lg:flex">
              {[
                { id: 'feed', label: 'Feed', icon: Home },
                { id: 'wall', label: '3D Wall', icon: Layers },
                { id: 'trending', label: 'Trending', icon: TrendingUp },
                { id: 'polls', label: 'Polls', icon: BarChart2 },
                { id: 'counter', label: 'Tea Counter', icon: Coffee },
                { id: 'rooms', label: 'Rooms', icon: Users },
                { id: 'mytea', label: 'My Tea', icon: User }
              ].map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigateTo(item.id)}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-gradient-to-r from-pink-500/30 to-amber-500/30 text-white ring-1 ring-pink-400/50'
                        : 'text-white/70 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Right Controls (Compact so nothing clips off-screen) */}
            <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
              <button aria-label="Explore the café" title="Explore the café"
                onClick={()=>{setMobileFeedFirst(false); setActiveView(null); setActiveStation('overview');}}
                className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2.5 py-1.5 text-xs font-semibold text-amber-100">Explore</button>
              <button
                onClick={() => {
                  const next = !mobileFeedFirst;
                  setMobileFeedFirst(next);
                  if (next) setActiveView('feed');
                }}
                className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-white/80 hover:bg-white/10"
                title="Toggle 3D Café vs Lightweight Feed-First Mode"
              >
                {mobileFeedFirst ? '3D' : 'Lite'}
              </button>

              <button
                onClick={() => setShowThemePicker(!showThemePicker)}
                className="rounded-full p-2 text-white/80 hover:bg-white/10"
                title="Visual Themes (8)"
              >
                <Palette className="h-4 w-4" />
              </button>

              <button
                onClick={() => setShowSoundMixer(!showSoundMixer)}
                className="rounded-full p-2 text-white/80 hover:bg-white/10"
                title="Café Soundscape"
              >
                {muted ? <VolumeX className="h-4 w-4 text-white/50" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
              </button>

              <button
                onClick={() => setShowNotifs(!showNotifs)}
                className="relative rounded-full p-2 text-white/80 hover:bg-white/10"
                title="Notifications"
              >
                <Bell className="h-4 w-4" />
                {notifications.some((n) => !n.read) && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-pink-500" />
                )}
              </button>

              <button
                onClick={() => { setEditingPost(null); setComposerPrompt(null); setComposerOpen(true); }}
                className="flex items-center gap-1 rounded-full bg-gradient-to-r from-pink-500 to-amber-500 px-3 py-1.5 text-xs font-bold text-white shadow-lg transition hover:scale-105"
              >
                <Plus className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Spill Tea</span>
              </button>
            </div>
          </header>

          {/* Main Content Overlay Area */}
          <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-3 pt-4 pb-24 sm:px-6 lg:flex-row">
            {/* Unobstructed 3D Café when overlay tab is closed OR viewing 3D Wall */}
            {!activeView ? null : activeView === 'wall' ? (
              <div className="pointer-events-auto mt-auto mb-12 flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-black/65 px-4 py-3 backdrop-blur-xl">
                <div>
                  <h2 className="stt-serif text-base font-bold text-white">Interactive 3D Confession Wall</h2>
                  <p className="text-xs text-white/75">
                    Tap or click a pinned note to open it. On desktop, hover to preview. Showing {Math.min(12, activePosts.length)} of {activePosts.length} active notes.
                  </p>
                </div>
                {(wallList || mobileFeedFirst) && (
                  <div className="max-h-56 w-full overflow-y-auto rounded-xl border border-amber-100/15 bg-slate-950/85 p-2">
                    {activePosts.slice(0,12).map(post => (
                      <button key={post.id} onClick={() => setSelectedPostId(post.id)}
                        className="mb-1 block w-full rounded-lg px-3 py-2 text-left text-xs text-amber-100 hover:bg-white/10">
                        <span className="block font-semibold text-amber-300">{post.category}</span>
                        <span className="line-clamp-2">{post.text}</span>
                      </button>
                    ))}
                    {!activePosts.length && <p className="p-3 text-xs">No active notes yet.</p>}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => setWallList(v => !v)} className="rounded-full border border-amber-300/35 bg-amber-200/10 px-4 py-1.5 text-xs font-semibold text-amber-100">{wallList ? 'Hide notes' : 'Read notes'}</button>
                  <button
                    onClick={() => navigateTo('feed')}
                    className="rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                  >
                    Open Feed
                  </button>
                  <button
                    onClick={() => { setEditingPost(null); setComposerOpen(true); }}
                    className="rounded-full bg-gradient-to-r from-pink-500 to-amber-500 px-4 py-1.5 text-xs font-bold text-white"
                  >
                    Pin a Note
                  </button>
                </div>
              </div>
            ) : (
              <section
                style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                className="pointer-events-auto flex w-full flex-col rounded-3xl border p-4 shadow-2xl backdrop-blur-xl sm:p-5 lg:max-w-2xl"
              >
                {/* Prominent Close Tab Header Bar */}
                <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
                  <span className="stt-serif text-base font-bold tracking-wide text-white">
                    {{
                      feed: 'Anonymous Confession Feed',
                      trending: 'Trending Tea',
                      polls: 'Anonymous Polls',
                      counter: 'The Tea Counter',
                      rooms: 'Community Rooms',
                      mytea: 'My Tea Dashboard'
                    }[activeView] || 'Spill the Tea'}
                  </span>
                  <button
                    onClick={() => setActiveView(null)}
                    title="Close tab & return to 3D Café"
                    aria-label="Close tab and return to 3D Café"
                    className="flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-medium text-white/85 transition hover:border-pink-400/60 hover:bg-pink-500/25 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" /> Close
                  </button>
                </div>

                {/* Local Demo Mode Banner */}
                {!isFirebaseConfigured && (
                  <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-2 text-[11px] text-cyan-100">
                    <span>
                      <strong>Local Demo Mode:</strong> Sample confessions are labeled. Your posts, votes, and comments work locally.
                    </span>
                    <button onClick={() => setShowGuidelines(true)} className="shrink-0 underline">
                      Privacy
                    </button>
                  </div>
                )}

                {isFirebaseConfigured && (
                  <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-[11px] text-white/80">
                    <span>{liveStatus === 'live' ? 'Shared live feed • Posts are visible to other visitors. Do not share personal information.' : 'Connecting to the shared café. Posting is unavailable until connected.'}</span>
                    <button onClick={() => setShowGuidelines(true)} className="shrink-0 underline">Privacy</button>
                  </div>
                )}
                {/* VIEW: FEED & POLLS */}
                {(activeView === 'feed' || activeView === 'polls') && (
                  <>
                    {/* Daily Conversation Prompt */}
                    {activeView === 'feed' && (
                      <div className="mb-4 rounded-2xl border border-amber-400/25 bg-gradient-to-r from-pink-500/15 to-amber-500/15 p-3.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold tracking-wider text-amber-300 uppercase">
                            Anonymous Confession Prompt
                          </span>
                          <button
                            onClick={() => { setEditingPost(null); setComposerPrompt(dailyPrompt); setComposerOpen(true); }}
                            className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white hover:bg-white/25"
                          >
                            Answer Anonymously
                          </button>
                        </div>
                        <p className="stt-serif mt-1.5 text-base font-semibold text-white">{dailyPrompt}</p>
                      </div>
                    )}

                    {/* Search & Filters */}
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <div className="relative flex-1 min-w-[180px]">
                        <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/40" />
                        <input
                          value={searchInput}
                          onChange={(e) => setSearchInput(e.target.value)}
                          placeholder="Search confessions or topics..."
                          className="w-full rounded-xl border border-white/15 bg-black/30 py-2 pr-3 pl-9 text-xs text-white placeholder-white/40 focus:border-pink-400 focus:outline-none"
                        />
                      </div>
                      <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white"
                      >
                        <option value="All" className="bg-[#1a112b]">All Categories</option>
                        {CATEGORIES.map((c) => <option key={c} value={c} className="bg-[#1a112b]">{c}</option>)}
                      </select>
                      <button
                        onClick={() => { setSwipeMode(!swipeMode); setSwipeIndex(0); }}
                        className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white/80 hover:bg-white/10"
                      >
                        {swipeMode ? 'List View' : 'Swipe Cards'}
                      </button>
                    </div>

                    {/* Feed Filter Tabs */}
                    <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1">
                      {[
                        { id: 'latest', label: 'Latest' },
                        { id: 'trending', label: 'Trending' },
                        { id: 'discussed', label: 'Most Discussed' },
                        { id: 'reacted', label: 'Most Reacted' },
                        { id: 'following', label: 'Following Topics' },
                        { id: 'ending', label: 'Ending Soon' }
                      ].map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setFeedFilter(f.id)}
                          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                            feedFilter === f.id
                              ? 'bg-pink-500 text-white'
                              : 'bg-white/5 text-white/70 hover:bg-white/10'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    {/* Feed List or Swipeable Card View */}
                    {activePosts.length === 0 ? (
                      <div className="py-12 text-center text-sm text-white/60">
                        No active confessions match this filter. Be the first to spill the tea!
                      </div>
                    ) : swipeMode ? (
                      <div className="space-y-3">
                        <ConfessionCard
                          post={activePosts[swipeIndex % activePosts.length]}
                          now={now}
                          userId={userId}
                          isBookmarked={bookmarks.includes(activePosts[swipeIndex % activePosts.length].id)}
                          onBookmark={(id) => setBookmarks((b) => b.includes(id) ? b.filter((x) => x !== id) : [...b, id])}
                          onReact={handleReact}
                          onVote={handleVote}
                          onOpenDetail={setSelectedPostId}
                          onReport={setReportTarget}
                          onDeletePost={handleDeletePost}
                          onEditPost={(p) => { setEditingPost(p); setComposerOpen(true); }}
                        />
                        <div className="flex items-center justify-between">
                          <button
                            onClick={() => setSwipeIndex((i) => (i - 1 + activePosts.length) % activePosts.length)}
                            className="flex items-center gap-1 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-white"
                          >
                            <ChevronLeft className="h-4 w-4" /> Prev
                          </button>
                          <span className="text-xs text-white/60">
                            {(swipeIndex % activePosts.length) + 1} / {activePosts.length}
                          </span>
                          <button
                            onClick={() => setSwipeIndex((i) => (i + 1) % activePosts.length)}
                            className="flex items-center gap-1 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-white"
                          >
                            Next <ChevronRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3.5">
                        {activePosts.slice(0, visibleCount).map((post) => (
                          <ConfessionCard
                            key={post.id}
                            post={post}
                            now={now}
                            userId={userId}
                            isBookmarked={bookmarks.includes(post.id)}
                            onBookmark={(id) => setBookmarks((b) => b.includes(id) ? b.filter((x) => x !== id) : [...b, id])}
                            onReact={handleReact}
                            onVote={handleVote}
                            onOpenDetail={setSelectedPostId}
                            onReport={setReportTarget}
                            onDeletePost={handleDeletePost}
                            onEditPost={(p) => { setEditingPost(p); setComposerOpen(true); }}
                          />
                        ))}
                        {visibleCount < activePosts.length && (
                          <button
                            onClick={() => setVisibleCount((c) => c + 10)}
                            className="w-full rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-white/80 hover:bg-white/10"
                          >
                            Load More Confessions
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}

                {/* VIEW: TRENDING TEA */}
                {activeView === 'trending' && (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-amber-400/25 bg-black/30 p-4">
                      <h2 className="stt-serif text-xl font-bold text-white">Trending Tea</h2>
                      <p className="mt-1 text-xs text-white/70">
                        Transparent ranking formula: <code className="text-amber-300">(Reactions×2 + Comments×3 + PollVotes×1.5) / (AgeHours + 2)^1.2</code>.
                        Zero artificial inflation—synced with the steaming mugs on the 3D Trending Table.
                      </p>
                    </div>
                    {[...activePosts]
                      .sort((a, b) => computeTrendingScore(b, now) - computeTrendingScore(a, now))
                      .slice(0, 8)
                      .map((p, idx) => (
                        <div key={p.id} className="relative">
                          <span className="absolute -top-2 -left-2 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-r from-pink-500 to-amber-500 text-xs font-bold text-white shadow">
                            #{idx + 1}
                          </span>
                          <ConfessionCard
                            post={p}
                            now={now}
                            userId={userId}
                            isBookmarked={bookmarks.includes(p.id)}
                            onBookmark={(id) => setBookmarks((b) => b.includes(id) ? b.filter((x) => x !== id) : [...b, id])}
                            onReact={handleReact}
                            onVote={handleVote}
                            onOpenDetail={setSelectedPostId}
                            onReport={setReportTarget}
                            onDeletePost={handleDeletePost}
                            onEditPost={(post) => { setEditingPost(post); setComposerOpen(true); }}
                          />
                        </div>
                      ))}
                  </div>
                )}

                {/* VIEW: THE TEA COUNTER (INTERACTIVE 3D DRINK MAKER) */}
                {activeView === 'counter' && (
                  <div className="space-y-4">
                    <div>
                      <h2 className="stt-serif text-xl font-bold text-white">The Tea Counter</h2>
                      <p className="text-xs text-white/70">
                        Craft your virtual late-night drink. Watch it pour live on the 3D counter and wear it beside your anonymous profile.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {DRINKS.map((d) => (
                        <button
                          key={d.id}
                          onClick={() => setDrinkConfig((prev) => ({ ...prev, drinkId: d.id, name: d.name, color: d.color }))}
                          className={`flex items-center gap-2 rounded-xl border p-2.5 text-left transition ${
                            drinkConfig.drinkId === d.id
                              ? 'border-amber-400 bg-amber-400/20 text-white'
                              : 'border-white/10 bg-white/5 text-white/80 hover:bg-white/10'
                          }`}
                        >
                          <span className="h-4 w-4 shrink-0 rounded-full border border-white/30" style={{ backgroundColor: d.color }} />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold">{d.name}</div>
                            <div className="truncate text-[10px] text-white/55">{d.desc}</div>
                          </div>
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 gap-3 rounded-2xl border border-white/10 bg-black/30 p-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs text-white/70">Cup Style</label>
                        <select
                          value={drinkConfig.cupStyle}
                          onChange={(e) => setDrinkConfig((p) => ({ ...p, cupStyle: e.target.value }))}
                          className="w-full rounded-lg border border-white/15 bg-black/50 px-2.5 py-2 text-xs text-white"
                        >
                          {CUP_STYLES.map((c) => <option key={c.id} value={c.id} className="bg-[#1a112b]">{c.label}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-white/70">Toppings</label>
                        <select
                          value={drinkConfig.topping}
                          onChange={(e) => setDrinkConfig((p) => ({ ...p, topping: e.target.value }))}
                          className="w-full rounded-lg border border-white/15 bg-black/50 px-2.5 py-2 text-xs text-white"
                        >
                          {TOPPINGS.map((t) => <option key={t.id} value={t.id} className="bg-[#1a112b]">{t.label}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-white/70">Milk Splash ({drinkConfig.milk}%)</label>
                        <input
                          type="range" min="0" max="100" value={drinkConfig.milk}
                          onChange={(e) => setDrinkConfig((p) => ({ ...p, milk: Number(e.target.value) }))}
                          className="w-full accent-amber-400"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-white/70">Sugar Cubes ({drinkConfig.sugar})</label>
                        <input
                          type="range" min="0" max="5" value={drinkConfig.sugar}
                          onChange={(e) => setDrinkConfig((p) => ({ ...p, sugar: Number(e.target.value) }))}
                          className="w-full accent-pink-400"
                        />
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        soundEngine.playSfx('pour');
                        setDrinkPourTrigger((n) => n + 1);
                        setProfile((p) => ({ ...p, favoriteDrink: drinkConfig.name }));
                        showToast(`Brewed ${drinkConfig.name} and placed it at your table!`);
                      }}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-500 to-pink-500 py-3 text-sm font-bold text-white shadow-lg transition hover:scale-[1.02]"
                    >
                      <Coffee className="h-4 w-4" /> Prepare Drink &amp; Equip Badge
                    </button>
                  </div>
                )}

                {/* VIEW: COMMUNITY ROOMS (12 ROOMS) */}
                {activeView === 'rooms' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="stt-serif text-xl font-bold text-white">
                          {selectedRoomId
                            ? COMMUNITY_ROOMS.find((r) => r.id === selectedRoomId)?.name
                            : 'Community Rooms (12)'}
                        </h2>
                        <p className="text-xs text-white/70">
                          Dedicated atmospheres with honest active post counts.
                        </p>
                      </div>
                      {selectedRoomId && (
                        <button
                          onClick={() => setSelectedRoomId(null)}
                          className="rounded-full bg-white/10 px-3 py-1.5 text-xs text-white"
                        >
                          ← All Rooms
                        </button>
                      )}
                    </div>

                    {!selectedRoomId ? (
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {COMMUNITY_ROOMS.map((room) => {
                          const count = posts.filter((p) => p.roomId === room.id && p.expiresAt > now).length;
                          const isFav = profile.favoriteRooms.includes(room.id);
                          return (
                            <div
                              key={room.id}
                              className="flex flex-col justify-between rounded-2xl border border-white/12 bg-black/30 p-3.5 transition hover:border-white/30"
                            >
                              <div className="flex items-start justify-between">
                                <button onClick={() => setSelectedRoomId(room.id)} className="text-left">
                                  <span className="text-lg">{room.emoji}</span>
                                  <h3 className="mt-1 text-sm font-bold text-white">{room.name}</h3>
                                  <p className="mt-0.5 text-xs text-white/60">{room.desc}</p>
                                </button>
                                <button
                                  onClick={() =>
                                    setProfile((p) => ({
                                      ...p,
                                      favoriteRooms: isFav
                                        ? p.favoriteRooms.filter((x) => x !== room.id)
                                        : [...p.favoriteRooms, room.id]
                                    }))
                                  }
                                  className="text-white/40 hover:text-amber-400"
                                >
                                  <Star className={`h-4 w-4 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                                </button>
                              </div>
                              <div className="mt-3 flex items-center justify-between text-[11px]">
                                <span style={{ color: room.accent }} className="font-semibold">
                                  {count} active {count === 1 ? 'note' : 'notes'}
                                </span>
                                <button
                                  onClick={() => setSelectedRoomId(room.id)}
                                  className="text-white/75 hover:text-white"
                                >
                                  Enter Room →
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {activePosts.length === 0 ? (
                          <p className="py-10 text-center text-xs text-white/60">
                            This room is quiet right now. Spill the first tea here!
                          </p>
                        ) : (
                          activePosts.map((p) => (
                            <ConfessionCard
                              key={p.id}
                              post={p}
                              now={now}
                              userId={userId}
                              isBookmarked={bookmarks.includes(p.id)}
                              onBookmark={(id) => setBookmarks((b) => b.includes(id) ? b.filter((x) => x !== id) : [...b, id])}
                              onReact={handleReact}
                              onVote={handleVote}
                              onOpenDetail={setSelectedPostId}
                              onReport={setReportTarget}
                              onDeletePost={handleDeletePost}
                              onEditPost={(post) => { setEditingPost(post); setComposerOpen(true); }}
                            />
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* VIEW: MY TEA DASHBOARD */}
                {activeView === 'mytea' && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-black/35 p-4">
                      <div className="flex items-center gap-3">
                        <AbstractAvatar seed={profile.nickname} color={profile.avatarColor} size={48} />
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-base font-bold text-white">{profile.nickname}</h2>
                            <button
                              onClick={() => setProfile((p) => ({ ...p, nickname: generateNickname() }))}
                              className="rounded-full bg-white/10 p-1.5 text-amber-300 hover:bg-white/20"
                              title="Regenerate anonymous nickname"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className="text-xs text-white/65">☕ {profile.favoriteDrink} • Anonymous Session</p>
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        {AVATAR_COLORS.map((c) => (
                          <button
                            key={c}
                            onClick={() => setProfile((p) => ({ ...p, avatarColor: c }))}
                            className={`h-5 w-5 rounded-full border-2 ${profile.avatarColor === c ? 'border-white scale-110' : 'border-transparent'}`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Honest Privacy Notice */}
                    <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-100/90">
                      <strong>Honest Anonymity Notice:</strong> Other visitors only see your generated nickname, avatar, and drink badge. We do not promise absolute anonymity—session IDs and moderation logs are used to prevent abuse and enforce post expiration.
                    </div>

                    {/* My Active Confessions */}
                    <div>
                      <h3 className="mb-2 text-sm font-bold text-white">
                        My Active Confessions ({posts.filter((p) => p.authorId === userId && p.expiresAt > now).length})
                      </h3>
                      <div className="space-y-2.5">
                        {posts
                          .filter((p) => p.authorId === userId && p.expiresAt > now)
                          .map((p) => (
                            <ConfessionCard
                              key={p.id}
                              post={p}
                              now={now}
                              userId={userId}
                              isBookmarked={bookmarks.includes(p.id)}
                              onBookmark={(id) => setBookmarks((b) => b.includes(id) ? b.filter((x) => x !== id) : [...b, id])}
                              onReact={handleReact}
                              onVote={handleVote}
                              onOpenDetail={setSelectedPostId}
                              onReport={setReportTarget}
                              onDeletePost={handleDeletePost}
                              onEditPost={(post) => { setEditingPost(post); setComposerOpen(true); }}
                            />
                          ))}
                      </div>
                    </div>

                    {/* Saved Confessions (Respecting Expiration) */}
                    <div>
                      <h3 className="mb-2 text-sm font-bold text-white">
                        Saved Confessions ({posts.filter((p) => bookmarks.includes(p.id) && p.expiresAt > now).length})
                      </h3>
                      <p className="mb-2 text-[11px] text-white/55">Expired confessions are automatically removed from bookmarks.</p>
                      <div className="space-y-2.5">
                        {posts
                          .filter((p) => bookmarks.includes(p.id) && p.expiresAt > now)
                          .map((p) => (
                            <ConfessionCard
                              key={p.id}
                              post={p}
                              now={now}
                              userId={userId}
                              isBookmarked
                              onBookmark={(id) => setBookmarks((b) => b.filter((x) => x !== id))}
                              onReact={handleReact}
                              onVote={handleVote}
                              onOpenDetail={setSelectedPostId}
                              onReport={setReportTarget}
                              onDeletePost={handleDeletePost}
                              onEditPost={(post) => { setEditingPost(post); setComposerOpen(true); }}
                            />
                          ))}
                      </div>
                    </div>

                    {/* Moderation Queue & Data Controls */}
                    <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
                      {!isFirebaseConfigured && <button
                        onClick={() => setShowModQueue(true)}
                        className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                      >
                        <Shield className="h-4 w-4 text-amber-300" /> Demo Moderator Queue ({reports.length})
                      </button>}
                      <button
                        onClick={() => setShowGuidelines(true)}
                        className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                      >
                        <FileText className="h-4 w-4 text-pink-300" /> Guidelines &amp; Privacy
                      </button>
                      <button
                        onClick={() => {
                          if (isFirebaseConfigured) {
                            showToast('Delete your live posts individually. Local preferences cleared.');
                          } else {
                            setPosts(prev => prev.filter(p => p.authorId !== userId));
                            showToast('Your local posts and saved items have been cleared.');
                          }
                          setBookmarks([]);
                          setDrafts([]);
                        }}
                        className="flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
                      >
                        <Trash2 className="h-4 w-4" /> Delete My Data
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}
          </main>

          {/* Sleek Low-Profile Floating Bottom 3D Station Pill Dock (Desktop — Never blocks the 3D Wall) */}
          {!mobileFeedFirst && (
            <div className="pointer-events-auto fixed bottom-4 left-1/2 z-30 hidden -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-black/65 p-1.5 shadow-2xl backdrop-blur-xl lg:flex">
              {[
                { id: 'overview', label: 'Explore café', view: null },
                { id: 'wall', label: 'Confession Wall', view: 'wall' },
                { id: 'booth', label: 'Private Booth', view: 'feed' },
                { id: 'trending', label: 'Trending Table', view: 'trending' },
                { id: 'polls', label: 'Poll Corner', view: 'polls' },
                { id: 'counter', label: 'Tea Counter', view: 'counter' },
                { id: 'lounge', label: 'Lounge', view: 'rooms' }
              ].map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    if (s.id === 'booth') {
                      setActiveStation('booth');
                      setEditingPost(null);
                      setComposerOpen(true);
                    } else {
                      navigateTo(s.view, s.id);
                    }
                  }}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                    activeStation === s.id
                      ? 'bg-gradient-to-r from-pink-500 to-amber-500 text-white shadow'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}

          {/* Mobile Bottom Navigation (Touch-Friendly + iPhone Safe-Area) */}
          <nav
            style={{ backgroundColor: theme.surfaceSolid, borderColor: theme.border, paddingBottom: 'env(safe-area-inset-bottom, 8px)' }}
            className="pointer-events-auto fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t px-2 pt-2 backdrop-blur-xl lg:hidden"
          >
            {[
              { id: 'feed', label: 'Feed', icon: Home },
              { id: 'wall', label: '3D Wall', icon: Layers },
              { id: 'trending', label: 'Trending', icon: TrendingUp },
              { id: 'counter', label: 'Tea', icon: Coffee },
              { id: 'rooms', label: 'Rooms', icon: Users },
              { id: 'mytea', label: 'My Tea', icon: User }
            ].map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => navigateTo(item.id)}
                  className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-xl px-2 text-[10px] font-medium ${
                    active ? 'text-pink-400' : 'text-white/65'
                  }`}
                >
                  <Icon className="mb-0.5 h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      )}

      {/* ==================================================================== */}
      {/* POPOVERS & MODALS                                                    */}
      {/* ==================================================================== */}

      {/* Theme Picker Popover (8 Complete Themes) */}
      {showThemePicker && (
        <div className="fixed top-16 right-4 z-50 w-72 rounded-2xl border border-white/15 bg-[#1a112b]/95 p-3.5 shadow-2xl backdrop-blur-xl">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-white">Dynamic 3D Themes (8)</span>
            <button onClick={() => setShowThemePicker(false)} className="text-white/60"><X className="h-4 w-4" /></button>
          </div>
          <div className="space-y-1.5">
            {Object.values(THEMES).map((t) => (
              <button
                key={t.id}
                onClick={() => handleThemeSelect(t.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl border p-2 text-left transition ${
                  themeKey === t.id ? 'border-pink-400 bg-pink-500/20' : 'border-white/10 bg-white/5 hover:bg-white/10'
                }`}
              >
                <span className="h-5 w-5 shrink-0 rounded-full border border-white/30" style={{ background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})` }} />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">{t.name}</div>
                  <div className="truncate text-[10px] text-white/60">{t.desc}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Procedural Web Audio Sound Mixer Popover */}
      {showSoundMixer && (
        <div className="fixed top-16 right-4 z-50 w-72 rounded-2xl border border-white/15 bg-[#1a112b]/95 p-4 shadow-2xl backdrop-blur-xl">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold text-white">Café Soundscape</span>
            <div className="flex items-center gap-1.5">
              <button onClick={toggleMute} className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                {muted ? 'Unmute' : 'Mute All'}
              </button>
              <button onClick={() => setShowSoundMixer(false)} className="rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white" title="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="space-y-2.5 text-xs">
            {[
              ['cafe', 'Café Murmur'],
              ['rain', 'Rain on Windows'],
              ['piano', 'Soft Piano'],
              ['lofi', 'Lo-Fi Ambience'],
              ['fire', 'Fireplace Crackling'],
              ['wind', 'Gentle Wind'],
              ['sfx', 'Tea & Paper SFX']
            ].map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-3">
                <span className="text-white/80">{label}</span>
                <input
                  type="range" min="0" max="1" step="0.05"
                  value={volumes[key]}
                  onChange={(e) => handleVolumeChange(key, Number(e.target.value))}
                  className="w-28 accent-pink-400"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Notifications Drawer */}
      {showNotifs && (
        <div className="fixed top-16 right-4 z-50 w-80 rounded-2xl border border-white/15 bg-[#1a112b]/95 p-4 shadow-2xl backdrop-blur-xl">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-white">Notifications</span>
            <button
              onClick={() => setNotifications((n) => n.map((x) => ({ ...x, read: true })))}
              className="text-[11px] text-amber-300 hover:underline"
            >
              Mark all read
            </button>
          </div>
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-white/50">No new activity yet.</p>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  onClick={() => { setSelectedPostId(n.postId); setShowNotifs(false); }}
                  className={`w-full rounded-xl border p-2.5 text-left text-xs ${
                    n.read ? 'border-white/5 bg-white/5 text-white/65' : 'border-pink-400/30 bg-pink-500/15 text-white'
                  }`}
                >
                  {n.text}
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Confession Detail Modal (Triggered from Feed OR 3D Confession Wall) */}
      {selectedPost && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-amber-400/30 bg-[#1a112b] p-5 shadow-2xl sm:rounded-3xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="rounded-full bg-amber-400/15 px-3 py-1 text-xs font-semibold text-amber-200">
                {selectedPost.category} • {formatRemaining(selectedPost.expiresAt, now)}
              </span>
              <button onClick={() => setSelectedPostId(null)} className="rounded-full p-2 text-white/70 hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="whitespace-pre-wrap text-base leading-relaxed text-white">{selectedPost.text}</p>
            {selectedPost.imageData && (
              <img src={selectedPost.imageData} alt="Attachment" className="mt-3 max-h-64 w-full rounded-xl object-cover" />
            )}
            {selectedPost.stickerId && (
              <div className="mt-3"><StickerDisplay stickerId={selectedPost.stickerId} size={68} /></div>
            )}

            {selectedPost.poll && (
              <PollWidget
                poll={selectedPost.poll}
                userId={userId}
                onVote={(optIdx) => handleVote(selectedPost.id, optIdx)}
                expired={selectedPost.expiresAt <= now}
              />
            )}

            <div className="mt-4">
              <ReactionBar
                reactions={selectedPost.reactions}
                myReaction={selectedPost.userReactions?.[userId]}
                onReact={(rId) => handleReact(selectedPost.id, rId)}
              />
            </div>

            <CommentSection
              post={selectedPost}
              userId={userId}
              onAddComment={handleAddComment}
              onEditComment={handleEditComment}
              onDeleteComment={handleDeleteComment}
              onReactComment={handleReactComment}
              onReport={setReportTarget}
              favoriteStickers={profile.favoriteStickers}
              onToggleFavoriteSticker={(id) =>
                setProfile((p) => ({
                  ...p,
                  favoriteStickers: p.favoriteStickers.includes(id)
                    ? p.favoriteStickers.filter((x) => x !== id)
                    : [...p.favoriteStickers, id]
                }))
              }
              recentStickers={profile.recentStickers}
            />
          </div>
        </div>
      )}

      {/* Spill Your Tea Composer Modal */}
      <ComposerModal
        open={composerOpen}
        onClose={() => { setComposerOpen(false); setEditingPost(null); setComposerPrompt(null); }}
        onPublish={handlePublish}
        editingPost={editingPost}
        initialPrompt={composerPrompt}
        drafts={drafts}
        onSaveDraft={(d) => { setDrafts((prev) => [{ id: `d-${Date.now()}`, ...d }, ...prev]); showToast('Draft saved!'); }}
        onLoadDraft={() => {}}
        onDeleteDraft={(id) => setDrafts((prev) => prev.filter((x) => x.id !== id))}
        favoriteStickers={profile.favoriteStickers}
        onToggleFavoriteSticker={(id) =>
          setProfile((p) => ({
            ...p,
            favoriteStickers: p.favoriteStickers.includes(id)
              ? p.favoriteStickers.filter((x) => x !== id)
              : [...p.favoriteStickers, id]
          }))
        }
        recentStickers={profile.recentStickers}
        rateLimitSeconds={rateLimitSeconds}
      />

      {/* Report / Block Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#1a112b] p-5 shadow-2xl">
            <h3 className="stt-serif text-lg font-bold text-white">Report or Block</h3>
            <p className="mt-1 text-xs text-white/65">Help keep the café cozy and safe for everyone.</p>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="mt-3 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
            >
              <option className="bg-[#1a112b]">Harassment or hate speech</option>
              <option className="bg-[#1a112b]">Personal identifying information (doxxing)</option>
              <option className="bg-[#1a112b]">Spam or self-promotion</option>
              <option className="bg-[#1a112b]">Threats or nonconsensual content</option>
            </select>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              {reportTarget.authorId && (
                <button
                  onClick={() => {
                    setProfile((p) => ({ ...p, blockedUsers: [...p.blockedUsers, reportTarget.authorId] }));
                    setReportTarget(null);
                    showToast('Anonymous identity blocked.');
                  }}
                  className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-200"
                >
                  Block User
                </button>
              )}
              <button onClick={() => setReportTarget(null)} className="rounded-xl bg-white/10 px-3.5 py-2 text-xs text-white">
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (isFirebaseConfigured) {
                    const ok = await liveAction(() => reportContent(firebaseDb, userId, reportTarget, reportReason), 'Report sent privately to the administrator.');
                    if (!ok) return;
                  } else {
                    setReports((r) => [{ id: `rep-${Date.now()}`, ...reportTarget, reason: reportReason, status: 'pending' }, ...r]);
                    showToast('Saved to local demo review queue.');
                  }
                  setReportTarget(null);
                }}
                className="rounded-xl bg-pink-500 px-4 py-2 text-xs font-bold text-white"
              >
                Submit Report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Moderator Review Queue Modal */}
      {showModQueue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#1a112b] p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="stt-serif text-lg font-bold text-white">Moderator Review Queue</h3>
              <button onClick={() => setShowModQueue(false)} className="text-white/60"><X className="h-5 w-5" /></button>
            </div>
            {reports.length === 0 ? (
              <p className="py-8 text-center text-xs text-white/60">No flagged items in the queue.</p>
            ) : (
              <div className="space-y-3">
                {reports.map((rep) => (
                  <div key={rep.id} className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
                    <div className="font-semibold text-amber-300">{rep.reason}</div>
                    <p className="mt-1 text-white/80">&ldquo;{(rep.snippet || '').slice(0, 120)}&rdquo;</p>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        onClick={() => {
                          setReports((r) => r.filter((x) => x.id !== rep.id));
                          showToast('Item approved and dismissed.');
                        }}
                        className="rounded-lg bg-emerald-500/20 px-3 py-1 font-semibold text-emerald-300"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => {
                          if (rep.type === 'post') handleDeletePost(rep.postId);
                          else handleDeleteComment(rep.postId, rep.commentId);
                          setReports((r) => r.filter((x) => x.id !== rep.id));
                          showToast('Flagged content removed.');
                        }}
                        className="rounded-lg bg-rose-500/25 px-3 py-1 font-semibold text-rose-200"
                      >
                        Remove Content
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Community Guidelines & Privacy Policy Modal */}
      {showGuidelines && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#1a112b] p-5 text-xs leading-relaxed text-white/80 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="stt-serif text-lg font-bold text-white">Community Guidelines &amp; Privacy</h3>
              <button onClick={() => setShowGuidelines(false)} className="text-white/60"><X className="h-5 w-5" /></button>
            </div>
            <p className="mb-2">
              <strong>1. Keep it Anonymous &amp; Safe:</strong> Never share personal identifying information (phone numbers, addresses, private handles), harassment, threats, or nonconsensual content.
            </p>
            <p className="mb-2">
              <strong>2. Disappearing Confessions:</strong> Notes are hidden from shared feeds around their selected expiry (1, 6, 12 or 24 hours). Expired notes and their comments cannot be read through the live app, but may be retained in the administrator’s database; this is not guaranteed automatic deletion.
            </p>
            <p>
              <strong>3. What We Store:</strong> The live feed shares your pseudonymous Firebase user ID, nickname, drink badge and posted content with other signed-in visitors. No real name or email is required. Do not post private information. You can delete your own active posts and comments; local preferences can be cleared in My Tea. Reports are visible only to the project administrator.
            </p>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full border border-amber-400/40 bg-[#1a112b]/95 px-5 py-2.5 text-xs font-semibold text-white shadow-2xl backdrop-blur-md lg:bottom-8">
          {toast}
        </div>
      )}
    </div>
  );
}