# Requirements Document

## Introduction

This feature extends the existing Flappy Kiro browser game (spec: `.kiro/specs/flappy-kiro/`) with four additions:

1. A language setting with five languages: Burmese, English, Simplified Chinese, Thai and Hindi. The player can switch language at any time and the choice persists across visits.
2. Collectible coins that appear occasionally during play. Coins are an in-game counter only and have no real-world monetary value.
3. A how-to-play Instructions screen shown in the selected language.
4. A main menu with Play, Instructions and Quit buttons in the middle of the canvas and a language selector in the top-left corner.

Existing gameplay, physics, collision, pipe scoring and High_Score behavior are unchanged. Everything is drawn on the canvas, all constants and player-visible strings live in `src/config.js`, and the game keeps running from `index.html` with no build step.

Assumptions made in this first version (please confirm or change):

- The game opens on the Menu instead of the Ready state. This supersedes Requirement 1.2 of the flappy-kiro spec for the initial state only.
- A browser page cannot close itself, so Quit on the Menu shows a goodbye message and leaves the player on the Menu. Quit during a round returns the player to the Menu and ends the current round.
- The default language is the stored choice, otherwise the browser language if supported, otherwise English. Previously the game was Burmese only.
- Coin_Total persists in localStorage across sessions, like the High_Score.
- Coins are placed inside pipe gaps. No new sound asset is added for coins.

## Glossary

- **Game**: The Flappy Kiro application running in a web browser.
- **Ghost**: The player-controlled character, as defined in the flappy-kiro spec.
- **Pipe_Pair**: A top pipe and a bottom pipe separated by a Gap, as defined in the flappy-kiro spec.
- **Gap**: The vertical opening of a Pipe_Pair.
- **Ground_Bar**: The dark footer bar at the bottom of the canvas.
- **Round**: One play session from start until a collision ends it.
- **Score**: The count of Pipe_Pairs passed in the current Round.
- **High_Score**: The highest Score achieved, persisted in localStorage.
- **Game_State**: One of Menu, Instructions, Ready, Playing or GameOver. Ready, Playing and GameOver keep their flappy-kiro meaning.
- **Menu**: The main menu state showing the Menu_Buttons and the Language_Selector.
- **Instructions_Screen**: The state that shows the how-to-play text and a Back button.
- **Menu_Button**: A canvas-drawn rectangular button. The Menu_Buttons are Play, Instructions and Quit.
- **Back_Button**: A Menu_Button on the Instructions_Screen that returns to the Menu.
- **Language**: One of the five supported languages, with codes `my` (Burmese), `en` (English), `zh` (Simplified Chinese), `th` (Thai) and `hi` (Hindi).
- **Language_Selector**: The control in the top-left corner of the canvas that shows the current Language and lets the player pick another one.
- **Native_Name**: The name of a Language written in that Language: မြန်မာ, English, 中文, ไทย, हिन्दी.
- **Translation_Table**: The set of player-visible strings in `cfg.texts`, with one complete entry per Language.
- **Language_Store**: The component that reads and writes the selected Language in localStorage.
- **Coin**: A collectible circular item drawn in gold inside a Gap that scrolls left with the Pipe_Pairs.
- **Coin_Count**: The number of Coins collected in the current Round.
- **Coin_Total**: The number of Coins collected across all Rounds, persisted in localStorage.
- **Coin_Store**: The component that reads and writes the Coin_Total in localStorage.
- **Renderer**: The component that draws all game elements to the canvas.
- **Score_Display**: The text in the Ground_Bar showing Score, High_Score and Coin_Count.

## Requirements

### Requirement 1: Language selection

**User Story:** As a player who speaks Burmese, English, Chinese, Thai or Hindi, I want to switch the game language, so that I can understand and play the game in my own language.

#### Acceptance Criteria

1. THE Game SHALL support exactly five Languages with the codes my (Burmese), en (English), zh (Simplified Chinese), th (Thai) and hi (Hindi).
2. WHILE Game_State is Menu or Instructions, THE Renderer SHALL draw the Language_Selector in the top-left corner of the 480x640 canvas, with its entire bounds, including any border, inside the canvas.
3. WHILE Game_State is Ready, Playing or GameOver, THE Renderer SHALL NOT draw the Language_Selector and THE Game SHALL ignore pointer and keyboard input directed at its bounds.
4. WHILE the Language_Selector is drawn, THE Renderer SHALL display the Native_Name of the current Language (မြန်မာ, English, 中文, ไทย or हिन्दी) inside its bounds.
5. WHEN the player activates the Language_Selector while the list is closed, THE Game SHALL open a list within 100 ms. The list SHALL contain exactly five entries, one for each Language, each showing that Language's Native_Name. The entry for the current Language SHALL be visibly marked, and no other entry SHALL be marked.
6. WHEN the player selects a Language from the open list, THE Game SHALL, within 100 ms of the selection, close the list and display every player-visible string in the selected Language.
7. WHEN the player activates the Language_Selector while the list is open, THE Game SHALL close the list within 100 ms and SHALL keep the current Language unchanged.
8. THE Renderer SHALL draw the Native_Name of each Language in that Language's own script, regardless of the current Language.
9. THE Translation_Table SHALL contain, for each of the five Languages, a non-empty string value for every player-visible string key. The keys SHALL cover button labels, prompts, the Game Over title, score labels, the coin label and every instruction line.
10. IF the Translation_Table has no non-empty value for a string key in the current Language, THEN THE Game SHALL display the English value for that key.
11. THE Game SHALL select, for each Language, a font stack from `cfg.fonts` that includes a fallback family covering that Language's script: Myanmar for my, CJK for zh, Thai for th and Devanagari for hi.
12. WHEN the Language changes, THE Game SHALL leave Game_State, Score, High_Score, Coin_Count and Coin_Total with the same values they had immediately before the change.

### Requirement 2: Language persistence

**User Story:** As a returning player, I want the game to remember my language, so that I do not have to choose it every visit.

#### Acceptance Criteria

1. WHEN the player selects a Language, THE Language_Store SHALL write the Language code, as one of `my`, `en`, `zh`, `th` or `hi`, to localStorage under the key `flappyKiro.language`, replacing any previously stored value, within 100 ms of the selection.
2. WHEN the page finishes loading, THE Language_Store SHALL read the value stored under the key `flappyKiro.language`.
3. IF the value read under `flappyKiro.language` is exactly one of `my`, `en`, `zh`, `th` or `hi` (case-sensitive, no surrounding whitespace), THEN THE Game SHALL use that Language for all displayed text from the first rendered frame.
4. IF the stored value is missing, empty, or not exactly one of the five codes, THEN THE Game SHALL use the first entry in the browser's preferred language list (in list order) whose primary language subtag, compared case-insensitively, equals one of the five codes.
5. IF no stored Language code is valid and no entry in the browser's preferred language list has a primary language subtag matching one of the five codes (including when the list is empty or unavailable), THEN THE Game SHALL use English (`en`).
6. FOR ALL supported Language codes, writing the code with the Language_Store and then reading it SHALL return the same code (round-trip property).
7. IF localStorage is unavailable or throws an error on read or write, THEN THE Language_Store SHALL keep the selected Language in memory for the current page session, THE Game SHALL continue running with the Language selected by the player (or, if none was selected, the Language determined by criteria 4 and 5), and THE Game SHALL NOT display an error message to the player.
8. IF a stored value was rejected as invalid under criterion 4, THEN THE Game SHALL leave the invalid stored value unchanged until the player next selects a Language.

### Requirement 3: Main menu

**User Story:** As a player, I want a main menu with clear buttons, so that I can start playing, read the instructions or leave the game.

#### Acceptance Criteria

1. WHEN the page finishes loading, THE Game SHALL set Game_State to Menu within 1 second, with Score 0, no Pipe_Pairs and no Coins.
2. WHILE Game_State is Menu, THE Renderer SHALL draw the Play, Instructions and Quit Menu_Buttons in that top-to-bottom order, stacked vertically, with each button's horizontal center within 1 logical pixel of the canvas horizontal center (240 logical pixels), and with the group's vertical center within 5% of the canvas height (32 logical pixels) of the canvas vertical center (320 logical pixels).
3. WHILE Game_State is Menu, THE Renderer SHALL label each Menu_Button with its text from the Translation_Table for the current Language.
4. WHILE Game_State is Menu, THE Renderer SHALL draw each Menu_Button with a hit area of at least 44 by 44 logical pixels, with a vertical gap of at least 8 logical pixels between adjacent buttons, and with the label fully contained inside the button bounds in every supported Language.
5. WHILE Game_State is Menu, THE Renderer SHALL draw the background, the clouds, the Ghost at its starting position and the Ground_Bar, all behind the Menu_Buttons and the Language_Selector in draw order.
6. WHEN the player clicks or taps inside the Play button bounds while Game_State is Menu, THE Game SHALL set Game_State to Ready, with Score 0, no Pipe_Pairs and no Coins, and SHALL keep the High_Score and Coin_Total unchanged.
7. WHEN the player clicks or taps inside the Instructions button bounds while Game_State is Menu, THE Game SHALL set Game_State to Instructions.
8. WHEN the player clicks or taps inside the Quit button bounds while Game_State is Menu, THE Game SHALL keep Game_State as Menu, keep the High_Score and Coin_Total unchanged, and THE Renderer SHALL show a short goodbye message from the Translation_Table for at least 2 seconds, because a browser page cannot close itself.
9. WHILE Game_State is Menu, THE Game SHALL ignore Space key presses and clicks or taps located outside every Menu_Button and the Language_Selector, leaving Game_State, Score, High_Score and Coin_Total unchanged.
10. WHEN a click or tap activates a Menu_Button, THE Game SHALL NOT apply a Flap or start a Round from that same input, other than the Game_State transition defined for that button.
11. WHILE Game_State is Menu, THE Game SHALL keep the Ghost, the clouds and all other moving elements at their current positions, so that their positions are identical across any two frames rendered at least 1 second apart.
12. IF a click or tap lands on the overlap of two Menu_Button bounds or on a Menu_Button and the Language_Selector, THEN THE Game SHALL activate only the control drawn topmost and SHALL NOT activate any other control from that input.

### Requirement 4: Quit and navigation during a round

**User Story:** As a player, I want to leave a round and return to the menu, so that I can change language, read the instructions or stop playing.

#### Acceptance Criteria

1. WHILE Game_State is Ready, Playing or GameOver, THE Game SHALL accept a single Escape key press as a quit input.
2. WHEN a quit input occurs, THE Game SHALL, within the same frame, set Game_State to Menu, set the Score to 0, remove all Pipe_Pairs and Coins, return the Ghost to its starting position with zero vertical velocity, and keep the stored High_Score and Coin_Total unchanged except as updated by criterion 5.
3. WHILE Game_State is Ready or GameOver, THE Renderer SHALL draw a Quit Menu_Button in the bottom-right area of the 480x640 logical canvas, fully above the Ground_Bar and fully inside the canvas bounds, labelled in the current Language.
4. WHEN the player clicks or taps inside the bounds of the Quit Menu_Button while Game_State is Ready or GameOver, THE Game SHALL perform the same transition as criterion 2 and SHALL NOT start a Round or apply a Flap.
5. WHEN a quit input occurs while Game_State is Playing, THE Game SHALL save the current High_Score and Coin_Total to storage before the first frame in which Game_State is Menu is rendered.
6. WHEN a quit input occurs while Game_State is Playing, THE Game SHALL NOT play `assets/game_over.wav`.
7. WHEN the player presses Escape while Game_State is Instructions, THE Game SHALL set Game_State to Menu within the same frame and SHALL leave the High_Score and Coin_Total unchanged.
8. IF saving the High_Score or Coin_Total fails during a quit input, THEN THE Game SHALL still set Game_State to Menu, keep the in-memory High_Score and Coin_Total values, and continue without displaying an error to the player.

### Requirement 5: Instructions screen

**User Story:** As a new player, I want on-screen instructions, so that I know how to play.

#### Acceptance Criteria

1. WHEN Game_State changes to Instructions, THE Renderer SHALL draw a title, the instruction lines and a Back_Button in the current Language, over the game background, within 100 ms of the change.
2. THE Instructions_Screen SHALL include exactly one instruction line for each of the following five topics: how to flap (press Space, click or tap), how to score (fly through the gaps between pipes), what ends a Round (touching a pipe, the ground or the top of the canvas), how to collect Coins, and how to return to the Menu (Escape key or the Quit button).
3. THE Renderer SHALL draw every instruction line with all of its text inside the 480x640 logical px canvas, with at least 16 px of margin to the left and right canvas edges, in every supported Language, wrapping a line onto additional rows where its width exceeds the available width between those margins.
4. THE Renderer SHALL draw the title, all instruction rows and the Back_Button without overlapping each other, in every supported Language.
5. WHEN the player clicks or taps inside the Back_Button bounds, THE Game SHALL set Game_State to Menu.
6. WHILE Game_State is Instructions, THE Language_Selector SHALL remain visible and accept input.
7. WHEN the Language changes while Game_State is Instructions, THE Renderer SHALL redraw the Instructions_Screen in the new Language within 100 ms and THE Game SHALL keep Game_State as Instructions.
8. WHILE Game_State is Instructions, THE Game SHALL ignore Space key presses and clicks or taps outside the Back_Button and the Language_Selector, leaving Game_State unchanged and starting no Round.

### Requirement 6: Coin generation

**User Story:** As a player, I want coins to appear now and then, so that I have an extra goal while flying.

#### Acceptance Criteria

1. WHEN a Pipe_Pair is created while Game_State is Playing, THE Game SHALL place one Coin with probability `cfg.coins.spawnChance` (default 0.35), with its center horizontally at the center of that Pipe_Pair and vertically at a uniformly random position inside the Gap, at least `cfg.coins.radius` plus 4 pixels from both Gap edges.
2. WHEN a frame is processed while Game_State is Playing, THE Game SHALL move every Coin leftward by `cfg.pipes.speed` multiplied by the frame time, capped at `cfg.physics.maxDt`, which is the same capped frame time used for Ghost movement.
3. WHEN the right edge of a Coin is at an x-coordinate less than 0, THE Game SHALL remove that Coin within the same frame.
4. WHILE Game_State is Menu, Instructions, Ready or GameOver, THE Game SHALL keep every Coin at its current position and SHALL NOT create or remove any Coin.
5. THE Game SHALL place at most one Coin per Pipe_Pair.
6. THE Game SHALL hold Coins in a fixed-capacity pool created at setup, so that creating, scrolling and removing Coins in the frame loop does not allocate memory.
7. IF a Coin is to be placed while all `cfg.coins.poolCapacity` pool entries are in use, THEN THE Game SHALL skip placing that Coin, SHALL continue the frame without error, and SHALL leave every existing Coin unchanged.
8. WHEN a Round is reset or the Menu is entered, THE Game SHALL release every Coin to the pool within the same frame, so that zero Coins are active afterward.
9. THE Game SHALL read coin radius, spawn chance and pool capacity from `cfg.coins`.
10. IF `cfg.coins.spawnChance` is less than 0, greater than 1, or not a finite number, THEN `createConfig` SHALL reject the configuration with an error indicating the invalid spawn chance, and SHALL NOT return a config object.

### Requirement 7: Coin collection

**User Story:** As a player, I want to earn coins by flying through them, so that I am rewarded for skillful flying.

#### Acceptance Criteria

1. WHEN the Ghost's bounding box overlaps a Coin's bounding square by at least 1 pixel on both axes while Game_State is Playing, THE Game SHALL remove that Coin and increase the Coin_Count by exactly 1 and the Coin_Total by exactly 1 within the same frame.
2. WHEN a Coin has been removed by collection, THE Game SHALL NOT increase the Coin_Count or the Coin_Total for that Coin in any later frame.
3. WHEN N Coins (1 ≤ N ≤ the maximum number of simultaneously live Coins) overlap the Ghost in the same frame, THE Game SHALL remove all N Coins and increase the Coin_Count by N and the Coin_Total by N within that frame.
4. IF the Ghost collides with a pipe, the ground or the top of the canvas in the same frame in which it overlaps one or more Coins, THEN THE Game SHALL collect every overlapped Coin in that frame, increase the Coin_Count and the Coin_Total accordingly, and set Game_State to GameOver exactly once.
5. THE Game SHALL produce identical Ghost positions, Score, High_Score and GameOver frame in a Round with Coins and in a Round without Coins, given the same inputs, the same frame times and the same random Gap positions.
6. WHEN a Round is reset, THE Game SHALL set the Coin_Count to 0, remove all live Coins, and leave the Coin_Total unchanged.
7. IF Game_State is not Playing, THEN THE Game SHALL leave the Coin_Count and the Coin_Total unchanged.
8. THE Game SHALL NOT assign real-world monetary value to Coins and SHALL NOT present any purchase or payment option for Coins.

### Requirement 8: Coin persistence

**User Story:** As a player, I want my collected coins remembered, so that my total grows over time.

#### Acceptance Criteria

1. WHEN the page finishes loading, THE Coin_Store SHALL read the stored value under the localStorage key `flappyKiro.coins` and set the in-memory Coin_Total to that value if it is a canonical base-10 integer string in the range 0 to 999,999,999. A canonical string contains only the digits 0-9, has no sign, whitespace, decimal point or exponent, and has no leading zeros except for the single string "0".
2. IF the stored value under `flappyKiro.coins` is absent, empty, not a canonical base-10 integer string, or outside the range 0 to 999,999,999, THEN THE Coin_Store SHALL set the in-memory Coin_Total to 0 and SHALL leave the stored value unchanged until the next write.
3. WHEN Game_State becomes GameOver, THE Coin_Store SHALL write the Coin_Total to localStorage under `flappyKiro.coins` as a canonical base-10 integer string before the GameOver screen is first rendered.
4. WHEN a quit input occurs while Game_State is Playing, THE Coin_Store SHALL write the Coin_Total to localStorage under `flappyKiro.coins` as a canonical base-10 integer string before the next screen is first rendered.
5. IF an increase would take the Coin_Total above 999,999,999, THEN THE Game SHALL set the Coin_Total to 999,999,999.
6. FOR ALL integer Coin_Total values from 0 to 999,999,999, writing the value with the Coin_Store and then reading it SHALL return the same value (round-trip property).
7. IF localStorage is unavailable or throws an error on a read, THEN THE Coin_Store SHALL set the in-memory Coin_Total to 0; IF it throws on a write, THEN THE Coin_Store SHALL keep the current in-memory Coin_Total. In both cases THE Game SHALL continue running for the rest of the page session without displaying an error.

### Requirement 9: Coin and score display

**User Story:** As a player, I want to see how many coins I have, so that I can track what I earned.

#### Acceptance Criteria

1. THE Renderer SHALL draw each Coin as a gold filled circle with a darker gold outline and a diameter of two times `cfg.coins.radius` logical pixels, centered on the Coin position, in z-order behind the Ghost and in front of the Pipe_Pairs and clouds.
2. WHILE Game_State is Ready, Playing or GameOver, THE Renderer SHALL draw the Score_Display in the Ground_Bar in bold white text, showing Score, High_Score and Coin_Count, each with its label from the Translation_Table for the current Language.
3. IF a single-line Score_Display in the current Language would be wider than 480 logical pixels, THEN THE Renderer SHALL split the Score_Display into a left text block and a right text block, so that every glyph of the Score_Display lies within the Ground_Bar bounds, with no text clipped by the canvas edges and no text overlapping the area above the Ground_Bar, in every Language.
4. WHEN the Coin_Count changes, THE Renderer SHALL show the updated Coin_Count in the Score_Display on the next rendered frame, and no later than 100 ms after the change.
5. WHILE Game_State is GameOver, THE Renderer SHALL show both the Coin_Count of the finished Round and the Coin_Total, each with its label from the Translation_Table for the current Language.
6. WHILE Game_State is Menu, THE Renderer SHALL show both the Coin_Total and the High_Score, each with its label from the Translation_Table for the current Language.
7. THE Renderer SHALL draw every Coin_Count, Coin_Total, Score and High_Score value as a non-negative integer in Western Arabic digits (0-9), with no thousands separators, no decimal point and no sign, in every Language.
8. IF a Coin_Count, Coin_Total, Score or High_Score value to be drawn is not a non-negative integer, THEN THE Renderer SHALL draw 0 for that value and SHALL leave the stored value unchanged.

### Requirement 10: Input routing

**User Story:** As a player, I want buttons to respond to my clicks without affecting gameplay, so that menus and play do not interfere.

#### Acceptance Criteria

1. WHEN a pointer press occurs on the canvas, THE Game SHALL convert its position to logical canvas coordinates (0 to 480 horizontally, 0 to 640 vertically) by dividing the offset from the canvas's top-left corner by the current ratio of the canvas's displayed CSS size to its logical size, and SHALL test the converted position against the bounds of every visible Menu_Button and the Language_Selector before any gameplay handling.
2. WHEN a pointer press falls inside the bounds of a visible Menu_Button or the Language_Selector, THE Game SHALL perform only that control's action, SHALL NOT perform a Flap, and SHALL NOT start a round.
3. IF a pointer press is inside the bounds of two or more visible controls, THEN THE Game SHALL perform the action of only the control drawn on top.
4. WHILE Game_State is Ready, Playing or GameOver, WHEN a pointer press that does not hit a visible Menu_Button or the Language_Selector occurs, or WHEN a Space keydown with repeat flag false occurs, THE Game SHALL handle it exactly as defined in the flappy-kiro spec.
5. WHEN a single physical input (one pointer press or one non-repeat key press) is received, THE Game SHALL apply at most one Game_State transition and at most one Flap.
6. WHILE Game_State is Menu or Instructions, WHEN the Up Arrow or Down Arrow key is pressed, THE Game SHALL move keyboard focus to the previous or next visible Menu_Button respectively, wrapping from the last to the first and from the first to the last, and SHALL draw a focus outline on the focused button that is at least 2 logical pixels wide and distinct in color from the button's fill and border.
7. WHILE Game_State is Menu or Instructions, WHEN Enter is pressed with a Menu_Button focused, THE Game SHALL perform that button's action once.
8. WHILE the Language_Selector list is open, WHEN a pointer press occurs outside the list, THE Game SHALL close the list, SHALL ignore the press for all other purposes, and SHALL NOT activate any Menu_Button or perform a Flap.
9. WHILE the Language_Selector list is open, WHEN a pointer press hits a language option, THE Game SHALL select that language, close the list, and SHALL NOT activate any Menu_Button.
10. WHEN the browser window is resized, THE Game SHALL recompute the canvas scale before handling the next pointer press, so that every hit area coincides with its drawn position within 1 logical pixel at any CSS canvas size from 240x320 to 1920x2560 pixels.

### Requirement 11: Compatibility with existing behavior

**User Story:** As a maintainer, I want the existing game behavior to stay intact, so that this feature does not break what already works.

#### Acceptance Criteria

1. THE Game SHALL produce the same results as the flappy-kiro spec for physics, collision, pipe generation, scoring and High_Score behavior in the Ready, Playing and GameOver states, so that every existing test in the `tests` directory passes, changed only where a test asserts the initial Game_State on page load.
2. THE Game SHALL read every new constant (button sizes, coin parameters, language codes, storage keys) from `src/config.js`, and THE Game SHALL contain no numeric or string literal for these constants outside `src/config.js`.
3. IF a new constant in the config passed to `createConfig` is missing, has the wrong type, is non-finite, is outside its documented bounds, or is a language code or storage key that is not a non-empty string, THEN `createConfig` SHALL throw an error identifying the invalid constant and SHALL NOT return a config object.
4. WHEN `createConfig` accepts a config, THE Game SHALL expose the new constants through the deep-frozen config object, so that assigning to any new constant at any depth leaves its value unchanged.
5. THE Game SHALL load every new source file with a classic `script` tag in `index.html`, attach its exports to the `FlappyKiro` namespace, and require no build step, no ES module syntax, and no network request for translations or fonts.
6. WHILE the Game_State is Playing, THE Game SHALL perform per-frame processing of Coins and the Round state without allocating new objects, arrays or closures, reusing pre-allocated storage for up to the Coin pool capacity defined in `src/config.js`.
7. IF a new storage read or write throws an error or returns an unusable value, THEN THE Game SHALL discard the failed operation, keep the in-memory state unchanged, show no error to the player, and continue running with the flappy-kiro behavior (including the existing High_Score storage-failure handling) unchanged.
8. THE Game SHALL keep every existing Burmese string in `cfg.texts` with identical text as the Burmese entry of the Translation_Table.
9. THE Game SHALL keep the High_Score storage key as `flappyKiro.high`, and SHALL read a value previously stored under that key as the same High_Score, and SHALL NOT use that key for any new stored value.
