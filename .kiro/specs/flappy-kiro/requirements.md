# Requirements Document

## Introduction

Flappy Kiro is a retro, endless-scrolling browser game. The player guides a ghost character (Ghosty) through gaps between green pipes. Each pipe pair passed scores one point. The game uses the existing assets `assets/ghosty.png`, `assets/jump.wav` and `assets/game_over.wav`. The visual style follows `img/example-ui.png`: a light-blue textured background, semi-transparent white rounded-rectangle clouds that drift at different speeds, green pipes with darker green caps, and a dark slate-blue ground bar at the bottom showing "Score: N | High: M" in bold white text. The high score persists across sessions using browser localStorage.

## Glossary

- **Game**: The Flappy Kiro application running in a web browser.
- **Ghost**: The player-controlled character, drawn with `assets/ghosty.png`.
- **Pipe_Pair**: A top pipe and a bottom pipe separated by a vertical Gap, each ending in a darker green cap.
- **Gap**: The vertical opening between the top pipe and bottom pipe of a Pipe_Pair through which the Ghost passes.
- **Cloud**: A semi-transparent white rounded-rectangle decoration drawn on the background behind the Pipe_Pairs and the Ghost, moving leftward at its own constant speed to create a parallax effect.
- **Ground_Bar**: The dark slate-blue footer bar at the bottom of the canvas that displays the Score_Display.
- **Score**: The count of Pipe_Pairs the Ghost has passed in the current round.
- **High_Score**: The highest Score achieved, persisted in localStorage.
- **Score_Display**: The text "Score: {Score} | High: {High_Score}" rendered in bold white in the Ground_Bar.
- **Flap**: An upward impulse applied to the Ghost by player input.
- **Round**: One play session from start until a collision ends it.
- **Renderer**: The component that draws the background, clouds, pipes, Ghost and Ground_Bar to the canvas.
- **Audio_Player**: The component that plays `assets/jump.wav` and `assets/game_over.wav`.
- **Score_Store**: The component that reads and writes the High_Score in localStorage.
- **Game_State**: One of Ready, Playing or GameOver.

## Requirements

### Requirement 1: Launch in the browser

**User Story:** As a player, I want to open the game in a web browser, so that I can play without installing anything.

#### Acceptance Criteria

1. THE Game SHALL run, when `index.html` is opened directly from the local file system, in the latest stable release of Chrome, Firefox, Edge and Safari on desktop, with no build step and no server-side component.
2. WHEN the page finishes loading, THE Game SHALL render a canvas showing the Ghost, the background and the Ground_Bar in the Ready state within 2 seconds of the load event on a desktop browser.
3. WHEN the page finishes loading, THE Game SHALL request `assets/ghosty.png`, `assets/jump.wav` and `assets/game_over.wav` from the `assets/` directory.
4. IF an asset fails to load or does not finish loading within 5 seconds, THEN THE Game SHALL continue running in the Ready state and SHALL NOT display a browser-level error dialog to the player.
5. IF `assets/ghosty.png` is unavailable, THEN THE Game SHALL draw the Ghost as a white rounded shape with two black eyes in place of the sprite, using the same position and collision size as the sprite.
6. IF `assets/jump.wav` or `assets/game_over.wav` is unavailable, THEN THE Game SHALL skip playback of that sound and SHALL continue gameplay without interruption.

### Requirement 2: Start and restart a round

**User Story:** As a player, I want to start and restart a round with a simple input, so that I can play repeatedly.

#### Acceptance Criteria

1. WHILE Game_State is Ready, THE Game SHALL display a prompt with text instructing the player to press Space, click, or tap to start.
2. WHEN the player presses Space, clicks the canvas, or taps the canvas while Game_State is Ready, THE Game SHALL set Game_State to Playing and apply one Flap to the Ghost within 100 ms of the input.
3. WHEN the player presses Space, clicks the canvas, or taps the canvas while Game_State is GameOver and at least 500 ms have elapsed since Game_State became GameOver, THE Game SHALL reset the Score to 0, remove all Pipe_Pairs, return the Ghost to its starting position, set Game_State to Ready, and not apply a Flap from that input.
4. IF a restart input occurs less than 500 ms after Game_State became GameOver, THEN THE Game SHALL ignore that input, keep Game_State as GameOver, and leave the Score, Pipe_Pairs, and Ghost position unchanged.
5. WHEN a single physical input (one key press, click, or tap) is received, THE Game SHALL treat it as one input and apply at most one state transition and at most one Flap.

### Requirement 3: Ghost movement

**User Story:** As a player, I want to control the ghost with a flap input, so that I can navigate through the pipes.

#### Acceptance Criteria

1. WHILE Game_State is Playing, THE Game SHALL increase the Ghost's downward velocity by a constant gravity of 1500 pixels per second squared, scaled by elapsed frame time, up to a maximum downward velocity of 900 pixels per second.
2. WHEN the player presses Space, clicks the canvas, or taps the canvas while Game_State is Playing, THE Game SHALL set the Ghost's vertical velocity to a fixed upward value of 450 pixels per second, replacing any previous vertical velocity, within the same frame in which the input is received.
3. WHILE Game_State is Ready, THE Game SHALL keep the Ghost at a starting position with its horizontal center at 25% of the canvas width (±1 pixel) and its vertical center at 50% of the canvas height (±1 pixel), and SHALL apply no gravity to the Ghost.
4. THE Game SHALL keep the Ghost's horizontal position constant in all Game_States.
5. WHILE Game_State is Playing, THE Game SHALL move the Ghost by its velocity multiplied by elapsed frame time, so that the same Flap timing produces Ghost vertical positions that differ by no more than 1 pixel between 60 Hz and 144 Hz display refresh rates after 3 seconds of play.
6. WHEN a frame is rendered, THE Renderer SHALL rotate the Ghost sprite according to its vertical velocity, tilting upward by up to 25 degrees when moving up, and downward by up to 90 degrees when falling, with 0 degrees when vertical velocity is 0.
7. IF the elapsed time between two frames exceeds 100 milliseconds, THEN THE Game SHALL cap the elapsed frame time used for movement at 100 milliseconds, so that the Ghost does not skip through obstacles.

### Requirement 4: Pipe generation and scrolling

**User Story:** As a player, I want an endless stream of pipes, so that the game continues as long as I survive.

#### Acceptance Criteria

1. WHILE Game_State is Playing, THE Game SHALL move every Pipe_Pair leftward at a constant horizontal speed of 120 pixels per second, with a tolerance of ±1 pixel per second.
2. WHEN Game_State changes to Playing from Ready, THE Game SHALL create the first Pipe_Pair with its left edge at the right edge of the canvas.
3. WHILE Game_State is Playing, THE Game SHALL create a new Pipe_Pair with its left edge at the right edge of the canvas whenever the horizontal distance between the right edge of the canvas and the left edge of the most recently created Pipe_Pair reaches 220 pixels.
4. WHEN a Pipe_Pair is created, THE Game SHALL choose the vertical position of its Gap at random, with a uniform distribution, so that the top of the Gap is at least 40 pixels below the top of the canvas and the bottom of the Gap is at least 40 pixels above the top of the Ground_Bar.
5. THE Game SHALL give every Pipe_Pair a Gap of 160 pixels in height, which is at least 60 pixels greater than the Ghost's height.
6. WHEN the right edge of a Pipe_Pair is at an x-coordinate less than 0 on the canvas, THE Game SHALL remove that Pipe_Pair within the same frame.
7. WHILE Game_State is not Playing, THE Game SHALL keep every Pipe_Pair at its current position and SHALL NOT create or remove any Pipe_Pair.

### Requirement 5: Collision and game over

**User Story:** As a player, I want clear consequences for hitting obstacles, so that the game is challenging.

#### Acceptance Criteria

1. WHEN the Ghost's bounding box overlaps a top pipe or bottom pipe of any Pipe_Pair by at least 1 pixel on both the horizontal and vertical axes, THE Game SHALL set Game_State to GameOver within the same frame update.
2. WHEN the bottom edge of the Ghost's bounding box reaches or passes the top edge of the Ground_Bar, THE Game SHALL set Game_State to GameOver within the same frame update.
3. WHEN the top edge of the Ghost's bounding box moves above the top edge of the canvas (y < 0), THE Game SHALL set Game_State to GameOver within the same frame update.
4. WHEN Game_State changes from Playing to GameOver, THE Audio_Player SHALL play `assets/game_over.wav` exactly once, starting within 100 ms of the change.
5. WHILE Game_State is GameOver, THE Game SHALL stop scrolling Pipe_Pairs, stop updating the Ghost position, and ignore flap input, so that Pipe_Pair positions and the Ghost position remain unchanged between frames.
6. WHILE Game_State is GameOver, THE Renderer SHALL display the text "Game Over" and a text prompt instructing the player to restart, both fully visible within the canvas, and SHALL continue to display the final Score.
7. IF `assets/game_over.wav` fails to load or play, THEN THE Game SHALL still set Game_State to GameOver and display the Game Over message, without showing an error dialog or halting the game loop.
8. IF multiple collision conditions (pipe, Ground_Bar, or top of canvas) are true in the same frame, THEN THE Game SHALL set Game_State to GameOver once and THE Audio_Player SHALL play `assets/game_over.wav` exactly once for that frame.

### Requirement 6: Scoring

**User Story:** As a player, I want to earn points for passing pipes, so that I can measure my progress.

#### Acceptance Criteria

1. WHEN the Ghost's horizontal position passes the right edge of a Pipe_Pair for the first time, THE Game SHALL increase the Score by exactly 1 within the same frame in which the pass is detected.
2. THE Game SHALL increase the Score by at most 1 for each Pipe_Pair, regardless of the number of frames in which the Ghost's horizontal position is beyond that Pipe_Pair's right edge.
3. WHEN a round is reset, THE Game SHALL set the Score to 0 before the first frame of the new round is rendered.
4. WHEN the Score changes, THE Game SHALL display the updated Score value on screen within the same frame as the change.
5. IF the Ghost collides with a Pipe_Pair or boundary before its horizontal position passes that Pipe_Pair's right edge, THEN THE Game SHALL leave the Score unchanged for that Pipe_Pair.

### Requirement 7: High score persistence

**User Story:** As a player, I want my best score remembered, so that I can try to beat it across sessions.

#### Acceptance Criteria

1. WHEN the page finishes loading, THE Score_Store SHALL read the High_Score from localStorage and set the in-memory High_Score to the stored value if it is a base-10 integer string in the range 0 to 999,999,999, or to 0 otherwise (missing, empty, negative, non-numeric, fractional, or out of range).
2. WHEN the Score exceeds the High_Score, THE Game SHALL set the High_Score equal to the Score within the same frame in which the Score changed.
3. WHEN Game_State becomes GameOver, THE Score_Store SHALL write the High_Score to localStorage before the GameOver screen is first rendered.
4. FOR ALL integer High_Score values from 0 to 999,999,999, writing the value with the Score_Store and then reading it SHALL return the same value (round-trip property).
5. IF localStorage is unavailable or throws an error on read or write, THEN THE Score_Store SHALL keep the High_Score in memory for the current page session, SHALL NOT display an error to the player, and THE Game SHALL continue running without interruption.
6. IF a localStorage write fails at GameOver, THEN THE Score_Store SHALL retain the High_Score in memory so that the GameOver screen and any subsequent round in the same page session display that High_Score.

### Requirement 8: Sound effects

**User Story:** As a player, I want audio feedback, so that the game feels responsive.

#### Acceptance Criteria

1. WHEN a Flap is applied while Game_State is Playing, or at the transition from Ready to Playing, THE Audio_Player SHALL start playback of `assets/jump.wav` from position 0 seconds within 50 ms of the Flap.
2. WHEN a Flap occurs while a previous `jump.wav` playback is still in progress, THE Audio_Player SHALL restart playback from position 0 seconds within 50 ms of the Flap, so that at most one `jump.wav` instance is audible at a time.
3. IF the browser rejects audio playback or `assets/jump.wav` fails to load, THEN THE Audio_Player SHALL suppress the error without displaying any error message to the player, and THE Game SHALL continue running with Game_State, physics updates, and input handling unchanged.
4. WHILE Game_State is Ready or GameOver, THE Audio_Player SHALL NOT play `jump.wav` in response to input, except for the Flap applied at the transition from Ready to Playing.

### Requirement 9: Visual presentation

**User Story:** As a player, I want the game to look like the reference design, so that it has a consistent retro feel.

#### Acceptance Criteria

1. THE Renderer SHALL draw a light-blue background covering 100% of the canvas area, with a visible texture pattern that gives it a hand-sketched appearance.
2. THE Renderer SHALL draw between 3 and 6 white rounded-rectangle Clouds on the background, each with an opacity between 0.4 and 0.8 inclusive, and each positioned with its vertical extent fully within the canvas bounds above the Ground_Bar.
3. THE Renderer SHALL draw each pipe in green with a darker green cap at the open end facing the Gap, with top pipes hanging from the top of the canvas and bottom pipes rising from the Ground_Bar.
4. THE Renderer SHALL draw the Ghost using `assets/ghosty.png` at a fixed on-canvas size that remains identical on every frame.
5. IF `assets/ghosty.png` fails to load, THEN THE Renderer SHALL draw a filled placeholder shape at the Ghost's position with the same on-canvas size and SHALL continue rendering all other elements.
6. THE Renderer SHALL draw the Ground_Bar in dark slate-blue across 100% of the canvas width at the bottom of the canvas.
7. THE Renderer SHALL draw the Score_Display in bold white text, fully contained within the Ground_Bar, in the format "Score: {Score} | High: {High_Score}", where Score and High_Score are non-negative integers with no thousands separators.
8. WHEN the Score or High_Score changes, THE Renderer SHALL show the updated values in the Score_Display on the next rendered frame, within 100 ms of the change.
9. WHEN the browser window size changes, THE Renderer SHALL scale the canvas, within 100 ms of the change, so that it keeps its original aspect ratio and fits entirely within the window with no cropping or distortion.
10. THE Renderer SHALL draw every Cloud behind every Pipe_Pair and behind the Ghost, so that the Cloud never covers a pipe or the Ghost.
11. THE Renderer SHALL draw each Cloud with semi-transparency, so that the background, and any Pipe_Pair or Ghost overlapping the Cloud's area, remain visible through the Cloud.
12. THE Game SHALL assign each Cloud its own constant leftward speed between 10 and 60 pixels per second, so that every Cloud moves slower than the Pipe_Pair speed of 120 pixels per second and at least two Clouds have different speeds.
13. THE Game SHALL assign Cloud speeds so that a Cloud with a larger width moves at a speed less than or equal to the speed of a Cloud with a smaller width, giving the appearance of depth (parallax).
14. WHILE Game_State is Playing, THE Game SHALL move every Cloud leftward by its speed multiplied by elapsed frame time, using the same capped frame time as the Ghost movement.
15. WHILE Game_State is Ready or GameOver, THE Game SHALL keep every Cloud at its current position.
16. WHEN the right edge of a Cloud is at an x-coordinate less than 0 on the canvas, THE Game SHALL reposition that Cloud with its left edge at the right edge of the canvas, within the same frame, keeping the Cloud's speed, width, opacity, and vertical position above the Ground_Bar.
17. WHEN a round is reset, THE Game SHALL keep the number of Clouds between 3 and 6 and SHALL keep each Cloud's speed within the range stated in criterion 12.