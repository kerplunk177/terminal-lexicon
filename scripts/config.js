/**
 * Global Category Taxonomy
 */
export const LEXICON_CATEGORIES = {
  religion: {
    id: "religion",
    label: "Religion & Faith",
    icon: "fa-solid fa-hands-praying",
    cssClass: "lex-cat-religion",
    accentColor: "#d4af37",
    terminalCode: "FAITH"
  },
  faction: {
    id: "faction",
    label: "Faction & Group",
    icon: "fa-solid fa-building-columns",
    cssClass: "lex-cat-faction",
    accentColor: "#00d2ff",
    terminalCode: "FACTION"
  },
  location: {
    id: "location",
    label: "Location & Region",
    icon: "fa-solid fa-location-crosshairs",
    cssClass: "lex-cat-location",
    accentColor: "#2ecc71",
    terminalCode: "LOCATION"
  },
  technology: {
    id: "technology",
    label: "Items & Technology",
    icon: "fa-solid fa-microchip",
    cssClass: "lex-cat-tech",
    accentColor: "#ff7b00",
    terminalCode: "ITEM / TECH"
  },
  person: {
    id: "person",
    label: "NPC & Character",
    icon: "fa-solid fa-id-badge",
    cssClass: "lex-cat-person",
    accentColor: "#a370f7",
    terminalCode: "NPC"
  }
};
/**
 * Merges built-in categories with any user-created custom categories stored in World Settings.
 */
export function getAllCategories() {
  let custom = {};
  try {
    if (game?.settings?.settings?.has("terminal-lexicon.customCategories")) {
      custom = game.settings.get("terminal-lexicon", "customCategories") || {};
    }
  } catch {}
  return { ...LEXICON_CATEGORIES, ...custom };
}

/**
 * Resolves a single category by ID (falling back to 'faction' if deleted/missing).
 */
export function getCategory(catId) {
  const all = getAllCategories();
  return all[catId] || all.faction || LEXICON_CATEGORIES.faction;
}

/**
 * Dynamically injects CSS rules for user-created categories so @g[links],
 * hover tooltips, and Dossier windows automatically use each custom category's hex color!
 */
export function syncDynamicCategoryStyles() {
  let styleEl = document.getElementById("lex-dynamic-category-styles");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "lex-dynamic-category-styles";
    document.head.appendChild(styleEl);
  }

  const all = getAllCategories();
  const rules = [];

  for (const cat of Object.values(all)) {
    if (!cat?.id || !cat?.accentColor) continue;
    const cssClass = cat.cssClass || `lex-cat-${cat.id}`;
    const color = cat.accentColor;

    rules.push(`
      .lex-term.${cssClass} {
        color: ${color};
        border-bottom-color: ${color};
      }
      .lex-card[data-category="${cat.id}"],
      .lex-viewer-shell[data-category="${cat.id}"] {
        --lex-cat-color: ${color};
        border-top: 2px solid ${color};
      }
      .lex-card[data-category="${cat.id}"] .lex-badge,
      .lex-viewer-shell[data-category="${cat.id}"] .lex-badge {
        color: ${color};
        border-color: ${color};
      }
    `);
  }

  styleEl.textContent = rules.join("\n");
}

/**
 * Curated FontAwesome Icons for the Visual Icon Browser
 */
export const LEXICON_ICON_LIBRARY = [
  { icon: "fa-solid fa-hands-praying", label: "Faith / Prayer" },
  { icon: "fa-solid fa-eye", label: "All-Seeing Eye" },
  { icon: "fa-solid fa-sun", label: "Solar / Divinity" },
  { icon: "fa-solid fa-moon", label: "Lunar / Eclipse" },
  { icon: "fa-solid fa-ankh", label: "Relic / Ankh" },
  { icon: "fa-solid fa-scale-balanced", label: "Law / Commerce" },
  { icon: "fa-solid fa-building-columns", label: "Faction / Guild" },
  { icon: "fa-solid fa-crown", label: "Sovereign / Crown" },
  { icon: "fa-solid fa-skull-crossbones", label: "Pirate / Threat" },
  { icon: "fa-solid fa-masks-theater", label: "Cabal / Intrigue" },
  { icon: "fa-solid fa-handshake-simple", label: "Alliance / Accord" },
  { icon: "fa-solid fa-shield-halved", label: "Defense / Guard" },
  { icon: "fa-solid fa-location-crosshairs", label: "Location / Pin" },
  { icon: "fa-solid fa-globe", label: "Planet / World" },
  { icon: "fa-solid fa-satellite", label: "Station / Outpost" },
  { icon: "fa-solid fa-dungeon", label: "Dungeon / Ruin" },
  { icon: "fa-solid fa-city", label: "City / Settlement" },
  { icon: "fa-solid fa-mountain-sun", label: "Wilderness" },
  { icon: "fa-solid fa-microchip", label: "Tech / Systems" },
  { icon: "fa-solid fa-shuttle-space", label: "Starship / Vessel" },
  { icon: "fa-solid fa-atom", label: "Science / Anomaly" },
  { icon: "fa-solid fa-biohazard", label: "Hazard / Plague" },
  { icon: "fa-solid fa-radiation", label: "Radiation" },
  { icon: "fa-solid fa-dna", label: "Genetics / Bio" },
  { icon: "fa-solid fa-robot", label: "Construct / Automaton" },
  { icon: "fa-solid fa-satellite-dish", label: "Comms / Signal" },
  { icon: "fa-solid fa-id-badge", label: "NPC / Contact" },
  { icon: "fa-solid fa-user-secret", label: "Informant / Agent" },
  { icon: "fa-solid fa-user-astronaut", label: "Pilot / Traveler" },
  { icon: "fa-solid fa-skull", label: "Boss / Enemy" },
  { icon: "fa-solid fa-hat-wizard", label: "Caster / Scholar" },
  { icon: "fa-solid fa-helmet-battle", label: "Warrior / Commander" },
  { icon: "fa-solid fa-dragon", label: "Monster / Creature" },
  { icon: "fa-solid fa-book-skull", label: "Secret Lore" },
  { icon: "fa-solid fa-scroll", label: "Quest / Hook" },
  { icon: "fa-solid fa-gem", label: "Loot / Treasure" },
  { icon: "fa-solid fa-coins", label: "Gold / Credits" },
  { icon: "fa-solid fa-flask-vial", label: "Potion / Alchemy" },
  { icon: "fa-solid fa-fire-flame-curved", label: "Fire / Magic" },
  { icon: "fa-solid fa-bolt", label: "Macro / Trigger" },
  { icon: "fa-solid fa-compass", label: "Exploration" },
  { icon: "fa-solid fa-network-wired", label: "Connections" },
  { icon: "fa-solid fa-key", label: "Clue / Key" },
  { icon: "fa-solid fa-gavel", label: "Rules / Reference" }
];

/**
 * Built-in PF2e / SF2e GM Screen Reference Presets
 */
export const GM_SCREEN_PRESETS = {
  dcs_by_level: {
    name: "DCs by Level (0-25), Spell Ranks & Simple DCs",
    type: "rule",
    customIcon: "fa-solid fa-dice-d20",
    span: 2,
    width: 620,
    pitch: "Standard difficulty classes for Levels 0-25, Spell Ranks 1-10, and Simple DCs.",
    deepLore: `
      <div class="codex-rule-columns" style="grid-template-columns: 1fr 1fr 1fr;">
        <table class="codex-rule-table">
          <thead><tr><th>Level</th><th>DC</th></tr></thead>
          <tbody>
            <tr><td>Lvl 0</td><td><strong>14</strong></td></tr>
            <tr><td>Lvl 1</td><td><strong>15</strong></td></tr>
            <tr><td>Lvl 2</td><td><strong>16</strong></td></tr>
            <tr><td>Lvl 3</td><td><strong>18</strong></td></tr>
            <tr><td>Lvl 4</td><td><strong>19</strong></td></tr>
            <tr><td>Lvl 5</td><td><strong>20</strong></td></tr>
            <tr><td>Lvl 6</td><td><strong>22</strong></td></tr>
            <tr><td>Lvl 7</td><td><strong>23</strong></td></tr>
            <tr><td>Lvl 8</td><td><strong>24</strong></td></tr>
            <tr><td>Lvl 9</td><td><strong>26</strong></td></tr>
            <tr><td>Lvl 10</td><td><strong>27</strong></td></tr>
            <tr><td>Lvl 11</td><td><strong>28</strong></td></tr>
            <tr><td>Lvl 12</td><td><strong>30</strong></td></tr>
          </tbody>
        </table>

        <table class="codex-rule-table">
          <thead><tr><th>Level</th><th>DC</th></tr></thead>
          <tbody>
            <tr><td>Lvl 13</td><td><strong>31</strong></td></tr>
            <tr><td>Lvl 14</td><td><strong>32</strong></td></tr>
            <tr><td>Lvl 15</td><td><strong>34</strong></td></tr>
            <tr><td>Lvl 16</td><td><strong>35</strong></td></tr>
            <tr><td>Lvl 17</td><td><strong>36</strong></td></tr>
            <tr><td>Lvl 18</td><td><strong>38</strong></td></tr>
            <tr><td>Lvl 19</td><td><strong>39</strong></td></tr>
            <tr><td>Lvl 20</td><td><strong>40</strong></td></tr>
            <tr><td>Lvl 21</td><td><strong>42</strong></td></tr>
            <tr><td>Lvl 22</td><td><strong>44</strong></td></tr>
            <tr><td>Lvl 23</td><td><strong>46</strong></td></tr>
            <tr><td>Lvl 24</td><td><strong>48</strong></td></tr>
            <tr><td>Lvl 25</td><td><strong>50</strong></td></tr>
          </tbody>
        </table>

        <div style="display: flex; flex-direction: column; gap: 8px;">
          <table class="codex-rule-table">
            <thead><tr><th>Proficiency</th><th>Simple DC</th></tr></thead>
            <tbody>
              <tr><td>Untrained</td><td><strong>10</strong></td></tr>
              <tr><td>Trained</td><td><strong>15</strong></td></tr>
              <tr><td>Expert</td><td><strong>20</strong></td></tr>
              <tr><td>Master</td><td><strong>30</strong></td></tr>
              <tr><td>Legendary</td><td><strong>40</strong></td></tr>
            </tbody>
          </table>

          <table class="codex-rule-table">
            <thead><tr><th>Spell Rank</th><th>DC</th></tr></thead>
            <tbody>
              <tr><td>Rank 1 / 2</td><td><strong>15 / 18</strong></td></tr>
              <tr><td>Rank 3 / 4</td><td><strong>20 / 23</strong></td></tr>
              <tr><td>Rank 5 / 6</td><td><strong>26 / 28</strong></td></tr>
              <tr><td>Rank 7 / 8</td><td><strong>31 / 34</strong></td></tr>
              <tr><td>Rank 9 / 10</td><td><strong>36 / 39</strong></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `
  },
  combat_maneuvers: {
    name: "Combat Maneuvers & Actions",
    type: "rule",
    customIcon: "fa-solid fa-hand-fist",
    span: 2,
    width: 620,
    pitch: "Skill vs. Defense DC targeting and outcomes for common combat actions.",
    deepLore: `
      <table class="codex-rule-table">
        <thead>
          <tr><th>Action</th><th>Check vs. DC</th><th>Crit Success</th><th>Success</th><th>Crit Failure</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Grapple</strong> (1A, Attack)</td>
            <td>Athletics vs. <strong>Fort DC</strong></td>
            <td><strong>Restrained</strong> until end of your next turn</td>
            <td><strong>Grabbed</strong> until end of your next turn</td>
            <td>Target can grab you or force you prone</td>
          </tr>
          <tr>
            <td><strong>Trip</strong> (1A, Attack)</td>
            <td>Athletics vs. <strong>Reflex DC</strong></td>
            <td><strong>Prone</strong> + <strong>1d6</strong> bludgeoning dmg</td>
            <td>Target falls <strong>Prone</strong></td>
            <td>You lose balance and fall <strong>Prone</strong></td>
          </tr>
          <tr>
            <td><strong>Shove</strong> (1A, Attack)</td>
            <td>Athletics vs. <strong>Fort DC</strong></td>
            <td>Push <strong>10 ft</strong> (can Stride after)</td>
            <td>Push <strong>5 ft</strong> (can Stride after)</td>
            <td>You lose balance and fall <strong>Prone</strong></td>
          </tr>
          <tr>
            <td><strong>Disarm</strong> (1A, Attack)</td>
            <td>Athletics vs. <strong>Reflex DC</strong></td>
            <td>Knock item from grasp to ground</td>
            <td><strong>-2</strong> to attacks with item; +2 to Disarm</td>
            <td>Off-guard until start of your next turn</td>
          </tr>
          <tr>
            <td><strong>Demoralize</strong> (1A, 30ft)</td>
            <td>Intimidation vs. <strong>Will DC</strong></td>
            <td><strong>Frightened 2</strong> (Immune 10m)</td>
            <td><strong>Frightened 1</strong> (Immune 10m)</td>
            <td>No effect (Target immune 10m)</td>
          </tr>
          <tr>
            <td><strong>Feint</strong> (1A, Melee)</td>
            <td>Deception vs. <strong>Perception DC</strong></td>
            <td>Off-guard to your melee until end of next turn</td>
            <td>Off-guard to your next melee attack this turn</td>
            <td>You are off-guard to target's melee</td>
          </tr>
          <tr>
            <td><strong>Escape</strong> (1A, Attack)</td>
            <td>Unarmed/Ath/Acro vs. <strong>Escape DC</strong></td>
            <td>Free + can Stride 5 ft</td>
            <td>Get free from Grabbed/Restrained</td>
            <td>Cannot attempt Escape again this turn</td>
          </tr>
          <tr>
            <td><strong>Aid</strong> (1A Prep + R)</td>
            <td>Skill/Atk vs. <strong>DC 15</strong> (Default)</td>
            <td><strong>+2</strong> (+3 Master, +4 Leg) circumstance</td>
            <td><strong>+1</strong> circumstance bonus</td>
            <td><strong>-1</strong> circumstance penalty</td>
          </tr>
        </tbody>
      </table>
    `
  },
  dying_recovery: {
    name: "Dying, Wounded & Treat Wounds",
    type: "rule",
    customIcon: "fa-solid fa-kit-medical",
    span: 1,
    width: 380,
    pitch: "Recovery check math, knockout rules, and Medicine Treat Wounds DCs/healing.",
    deepLore: `
      <table class="codex-rule-table">
        <thead><tr><th>Rank</th><th>Medicine DC</th><th>Base Healing</th><th>Crit Bonus</th></tr></thead>
        <tbody>
          <tr><td>Trained</td><td><strong>DC 15</strong></td><td>2d8</td><td>+2d8</td></tr>
          <tr><td>Expert</td><td><strong>DC 20</strong></td><td>2d8 + 10</td><td>+2d8</td></tr>
          <tr><td>Master</td><td><strong>DC 30</strong></td><td>2d8 + 30</td><td>+2d8</td></tr>
          <tr><td>Legendary</td><td><strong>DC 40</strong></td><td>2d8 + 50</td><td>+2d8</td></tr>
        </tbody>
      </table>
      <p style="margin: 8px 0 0 0; opacity: 0.9;">
        <strong>Recovery Check:</strong> Flat DC = <strong>10 + Dying Value</strong>.<br/>
        <strong>Knockout (0 HP):</strong> Move initiative before attacker; gain <em>Dying 1 + Wounded</em> (or <em>2 + Wounded</em> on crit/nonlethal fail).<br/>
        <strong>Stabilize / Heal:</strong> Lose Dying and increase <strong>Wounded +1</strong>.
      </p>
    `
  },
  dc_adjustments_cover: {
    name: "DC Adjustments & Cover",
    type: "rule",
    customIcon: "fa-solid fa-shield-halved",
    span: 1,
    width: 360,
    pitch: "Difficulty modifiers, rarity adjustments, and cover bonuses.",
    deepLore: `
      <table class="codex-rule-table">
        <thead><tr><th>Difficulty / Rarity</th><th>Adj.</th></tr></thead>
        <tbody>
          <tr><td>Incredibly Easy</td><td><strong>-10</strong></td></tr>
          <tr><td>Very Easy</td><td><strong>-5</strong></td></tr>
          <tr><td>Easy</td><td><strong>-2</strong></td></tr>
          <tr><td>Hard / Uncommon</td><td><strong>+2</strong></td></tr>
          <tr><td>Very Hard / Rare</td><td><strong>+5</strong></td></tr>
          <tr><td>Incredibly Hard / Unique</td><td><strong>+10</strong></td></tr>
        </tbody>
      </table>
      <table class="codex-rule-table" style="margin-top: 8px;">
        <thead><tr><th>Cover Type</th><th>AC / Reflex / Stealth</th></tr></thead>
        <tbody>
          <tr><td>Lesser Cover (Creature)</td><td><strong>+1 circumstance</strong></td></tr>
          <tr><td>Standard Cover</td><td><strong>+2 circumstance</strong></td></tr>
          <tr><td>Greater Cover (Take Cover)</td><td><strong>+4 circumstance</strong></td></tr>
        </tbody>
      </table>
    `
  },
  detection_visibility: {
    name: "Detection & Visibility States",
    type: "rule",
    customIcon: "fa-solid fa-eye",
    span: 1,
    width: 360,
    pitch: "Flat checks and targeting rules for Concealed, Hidden, and Undetected.",
    deepLore: `
      <table class="codex-rule-table">
        <thead><tr><th>State</th><th>Flat Check</th><th>Off-Guard?</th></tr></thead>
        <tbody>
          <tr><td><strong>Observed</strong></td><td>None</td><td>No</td></tr>
          <tr><td><strong>Concealed</strong> (Light Fog/Dim)</td><td><strong>DC 5</strong></td><td>No</td></tr>
          <tr><td><strong>Hidden</strong> (Known Square)</td><td><strong>DC 11</strong></td><td>Yes</td></tr>
          <tr><td><strong>Undetected</strong> (Unknown Sq.)</td><td><strong>DC 11</strong> (Secret)</td><td>Yes</td></tr>
        </tbody>
      </table>
      <p style="margin: 8px 0 0 0; opacity: 0.9;">
        <strong>Seek (1A):</strong> Secret Perception vs. Stealth DC (30ft burst or 15ft cone).<br/>
        <strong>Point Out (1A):</strong> Makes Undetected -> Hidden to allies.
      </p>
    `
  },
  travel_speeds: {
    name: "Overland & Exploration Travel",
    type: "rule",
    customIcon: "fa-solid fa-compass",
    span: 1,
    width: 380,
    pitch: "Movement speed to miles per hour and per day.",
    deepLore: `
      <table class="codex-rule-table">
        <thead><tr><th>Speed</th><th>Per Min</th><th>Per Hour</th><th>Per Day (8h)</th></tr></thead>
        <tbody>
          <tr><td>15 ft</td><td>150 ft</td><td>1.5 mi</td><td>12 mi</td></tr>
          <tr><td>20 ft</td><td>200 ft</td><td>2 mi</td><td>16 mi</td></tr>
          <tr><td>25 ft</td><td>250 ft</td><td>2.5 mi</td><td>20 mi</td></tr>
          <tr><td>30 ft</td><td>300 ft</td><td>3 mi</td><td>24 mi</td></tr>
          <tr><td>35 ft</td><td>350 ft</td><td>3.5 mi</td><td>28 mi</td></tr>
          <tr><td>40 ft</td><td>400 ft</td><td>4 mi</td><td>32 mi</td></tr>
          <tr><td>50 ft</td><td>500 ft</td><td>5 mi</td><td>40 mi</td></tr>
        </tbody>
      </table>
      <p style="margin: 8px 0 0 0; opacity: 0.9;">
        <strong>Difficult Terrain:</strong> Halves speed. <strong>Greater Difficult:</strong> Thirds speed.<br/>
        <strong>Hustle (Con mod x 10m, min 10m):</strong> Doubles speed temporarily.
      </p>
    `
  },
  exploration_downtime: {
    name: "Exploration & Downtime Activities",
    type: "rule",
    customIcon: "fa-solid fa-campground",
    span: 2,
    width: 620,
    pitch: "Standard travel activities (half speed unless noted) and downtime rules.",
    deepLore: `
      <table class="codex-rule-table">
        <thead><tr><th>Exploration Activity</th><th>Speed</th><th>Effect</th></tr></thead>
        <tbody>
          <tr><td><strong>Avoid Notice</strong></td><td>Half</td><td>Roll Stealth for initiative AND vs. passive Perception DCs</td></tr>
          <tr><td><strong>Defend</strong></td><td>Half</td><td>Raise a Shield (+2 AC) before your first turn begins</td></tr>
          <tr><td><strong>Detect Magic</strong></td><td>Half</td><td>Ping magic aura presence every 300 ft (full speed at Master)</td></tr>
          <tr><td><strong>Investigate</strong></td><td>Half</td><td>Secret Recall Knowledge on clues & surroundings</td></tr>
          <tr><td><strong>Repeat a Spell</strong></td><td>Half</td><td>Repeatedly cast a 2-action cantrip or sustain a spell</td></tr>
          <tr><td><strong>Scout</strong></td><td>Half</td><td>Entire party gains <strong>+1 circumstance</strong> to Initiative rolls</td></tr>
          <tr><td><strong>Search</strong></td><td>Half</td><td>Secret Perception checks for traps & hidden doors</td></tr>
          <tr><td><strong>Track</strong></td><td>Half</td><td>Survival vs. Track DC (full speed at -5 penalty)</td></tr>
          <tr><td><strong>Refocus / Treat Wounds</strong></td><td>Stop</td><td><strong>10 Minutes:</strong> Recover 1 Focus Point or roll Medicine check</td></tr>
        </tbody>
      </table>
      <table class="codex-rule-table" style="margin-top: 8px;">
        <thead><tr><th>Downtime Activity</th><th>Duration</th><th>Summary</th></tr></thead>
        <tbody>
          <tr><td><strong>Earn Income</strong></td><td>1+ Days</td><td>Lore / Performance / Crafting vs. Task Level DC</td></tr>
          <tr><td><strong>Craft</strong></td><td>1-2 Days Setup</td><td>Supply 50% value in materials; Crafting check vs. Item Level DC</td></tr>
          <tr><td><strong>Retrain</strong></td><td>1 Week</td><td>Swap a feat, skill training, or selectable class feature</td></tr>
          <tr><td><strong>Subsist</strong></td><td>8 Hours</td><td>Society or Survival vs. Environment DC for food & shelter</td></tr>
        </tbody>
      </table>
    `
  },
  encounter_budget: {
    name: "Encounter Threat & XP Math",
    type: "rule",
    customIcon: "fa-solid fa-skull-crossbones",
    span: 2,
    width: 580,
    pitch: "XP budgets by threat tier and creature XP values by relative party level.",
    deepLore: `
      <div class="codex-rule-columns">
        <table class="codex-rule-table">
          <thead><tr><th>Threat</th><th>4-PC Budget</th><th>Char. Adj.</th></tr></thead>
          <tbody>
            <tr><td>Trivial</td><td><strong>40 XP</strong></td><td>+/- 10 XP</td></tr>
            <tr><td>Low</td><td><strong>60 XP</strong></td><td>+/- 15 XP</td></tr>
            <tr><td>Moderate</td><td><strong>80 XP</strong></td><td>+/- 20 XP</td></tr>
            <tr><td>Severe</td><td><strong>120 XP</strong></td><td>+/- 30 XP</td></tr>
            <tr><td>Extreme</td><td><strong>160 XP</strong></td><td>+/- 40 XP</td></tr>
          </tbody>
        </table>
        <table class="codex-rule-table">
          <thead><tr><th>Creature Level</th><th>XP</th><th>Role</th></tr></thead>
          <tbody>
            <tr><td>Party -4</td><td><strong>10</strong></td><td>Lackey (Low)</td></tr>
            <tr><td>Party -3</td><td><strong>15</strong></td><td>Lackey (Mod)</td></tr>
            <tr><td>Party -2</td><td><strong>20</strong></td><td>Standard</td></tr>
            <tr><td>Party -1</td><td><strong>30</strong></td><td>Standard</td></tr>
            <tr><td>Party +0</td><td><strong>40</strong></td><td>Lieutenant</td></tr>
            <tr><td>Party +1</td><td><strong>60</strong></td><td>Boss (Low/Mod)</td></tr>
            <tr><td>Party +2</td><td><strong>80</strong></td><td>Boss (Mod/Sev)</td></tr>
            <tr><td>Party +3</td><td><strong>120</strong></td><td>Boss (Sev/Ext)</td></tr>
            <tr><td>Party +4</td><td><strong>160</strong></td><td>Solo Extreme</td></tr>
          </tbody>
        </table>
      </div>
    `
  }
};

/**
 * Board Creation Templates
 */
export const CODEX_BOARD_TEMPLATES = {
  blank: {
    label: "Blank Board (Empty Canvas)",
    icon: "fa-solid fa-chalkboard",
    cards: []
  },
  prep: {
    label: "Session Prep (Checklist, Encounters, NPCs & Clues)",
    icon: "fa-solid fa-clipboard-list",
    cards: [
      {
        name: "Session Checklist",
        type: "note",
        customIcon: "fa-solid fa-list-check",
        customColor: "#e3b341",
        x: 20,
        y: 20,
        width: 350,
        pitch: "Opening recap, pacing beats, and session goals.",
        deepLore: `<p>[ ] Recap last session</p>\n<p>[ ] Character spotlight moment</p>\n<p>[ ] Main scene complication</p>\n<p>[ ] Award Hero Points / XP</p>`
      },
      {
        name: "Encounters & Scenes",
        type: "note",
        customIcon: "fa-solid fa-skull",
        customColor: "#ff3344",
        x: 390,
        y: 20,
        width: 360,
        pitch: "Drag Actors, Hazards, and Spells from the sidebar onto this card.",
        deepLore: `<p><strong>Environment:</strong> Dim light, low cover.</p>\n<p><strong>Notes:</strong> Reinforcements arrive on Round 3.</p>`
      },
      {
        name: "Active NPCs & Factions",
        type: "npc",
        customIcon: "fa-solid fa-id-badge",
        customColor: "#a370f7",
        x: 770,
        y: 20,
        width: 350,
        pitch: "Key characters in tonight's session and what they want.",
        deepLore: `<p><strong>Key Contact:</strong> Wants a favor before paying out.</p>\n<p><strong>Rival:</strong> Watching from the sidelines.</p>`
      },
      {
        name: "Clues, Rumors & Loot",
        type: "note",
        customIcon: "fa-solid fa-gem",
        customColor: "#00d2ff",
        x: 20,
        y: 290,
        width: 350,
        pitch: "Discoverable clues, @g[lexicon] links, and treasure.",
        deepLore: `<p>[ ] Clue 1: Locked journal in the desk</p>\n<p>[ ] Clue 2: Overheard rumor at the tavern/dock</p>\n<p>[ ] Loot: Consumables & gold</p>`
      }
    ]
  },
  combat: {
    label: "Combat GM Screen (Maneuvers, DCs, Dying & Visibility)",
    icon: "fa-solid fa-skull-crossbones",
    cards: [
      { presetId: "combat_maneuvers", x: 20, y: 20, width: 620 },
      { presetId: "dying_recovery", x: 660, y: 20, width: 380 },
      { presetId: "dcs_by_level", x: 20, y: 380, width: 620 },
      { presetId: "detection_visibility", x: 660, y: 310, width: 380 },
      { presetId: "dc_adjustments_cover", x: 660, y: 560, width: 380 }
    ]
  },
  exploration: {
    label: "Exploration & Downtime (Travel, Activities & DCs)",
    icon: "fa-solid fa-compass",
    cards: [
      { presetId: "exploration_downtime", x: 20, y: 20, width: 620 },
      { presetId: "travel_speeds", x: 660, y: 20, width: 380 },
      { presetId: "dcs_by_level", x: 20, y: 420, width: 620 }
    ]
  }
};