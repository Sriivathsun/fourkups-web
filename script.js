// Physics engine module aliases
const Engine = Matter.Engine,
    Render = Matter.Render,
    Runner = Matter.Runner,
    Bodies = Matter.Bodies,
    Composite = Matter.Composite,
    Mouse = Matter.Mouse,
    MouseConstraint = Matter.MouseConstraint,
    Events = Matter.Events,
    Body = Matter.Body,
    Vector = Matter.Vector;

let engine;
let runner;
let isGravityActive = false;

// Store walls globally to update them on resize
let currentWalls = [];

// Interaction Flags
let isSpacePressed = false;
let isLeftPressed = false;
let isRightPressed = false;
let mousePosition = { x: 0, y: 0 };

// Initialize the app
function init() {
    // Add event listener to trigger gravity (Click only)
    document.addEventListener('click', triggerGravity);

    // Add Interaction Listeners
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('keyup', handleKeyUp);
    document.addEventListener('mousemove', (e) => {
        mousePosition.x = e.clientX;
        mousePosition.y = e.clientY;
    });
}

function handleKeyDown(e) {
    if (e.code === 'Space') isSpacePressed = true;
    if (e.code === 'ArrowLeft') isLeftPressed = true;
    if (e.code === 'ArrowRight') isRightPressed = true;
}

function handleKeyUp(e) {
    if (e.code === 'Space') isSpacePressed = false;
    if (e.code === 'ArrowLeft') isLeftPressed = false;
    if (e.code === 'ArrowRight') isRightPressed = false;
}

function triggerGravity() {
    if (isGravityActive) return;
    isGravityActive = true;

    // Remove listener
    document.removeEventListener('click', triggerGravity);

    // Add Double Click for Explosion
    document.addEventListener('dblclick', triggerExplosion);

    startPhysics();
}

function triggerExplosion() {
    if (!engine) return;

    // CREATE EXPLOSION VFX
    createExplosionVFX(mousePosition.x, mousePosition.y);

    const bodies = Composite.allBodies(engine.world);
    const explosionStrength = 0.5; // Strength of the blast

    bodies.forEach(body => {
        if (!body.isStatic) {
            const forceVector = Vector.sub(body.position, mousePosition);
            const normalized = Vector.normalise(forceVector);
            const dist = Vector.magnitude(forceVector);

            // Further objects get less force (Inverse square law-ish)
            const multiplier = Math.max(0, 500 - dist) / 500;

            Body.applyForce(body, body.position, {
                x: normalized.x * explosionStrength * multiplier,
                y: normalized.y * explosionStrength * multiplier
            });
        }
    });
}

// --- VFX FUNCTIONS ---
function createExplosionVFX(x, y) {
    const vfxContainer = document.getElementById('vfx-container');
    const particleCount = 20;

    for (let i = 0; i < particleCount; i++) {
        const particle = document.createElement('div');
        particle.classList.add('explosion-particle');

        // Random spread
        const angle = Math.random() * Math.PI * 2;
        // Increase spread distance for better visibility
        const dist = 50 + Math.random() * 100; // Spread radius
        const tx = Math.cos(angle) * dist;
        const ty = Math.sin(angle) * dist;

        particle.style.left = `${x}px`;
        particle.style.top = `${y}px`;
        particle.style.transform = `translate(0,0)`;

        // JS handles movement, CSS handles fade
        particle.style.transition = 'transform 0.6s ease-out';

        vfxContainer.appendChild(particle);

        // Trigger animation next frame
        requestAnimationFrame(() => {
            particle.style.transform = `translate(${tx}px, ${ty}px)`;
        });

        // Cleanup
        setTimeout(() => particle.remove(), 800);
    }
}

function updateBlackHoleVFX(active, x, y) {
    const cursor = document.getElementById('black-hole-cursor');
    if (active) {
        cursor.classList.add('active');
        cursor.style.left = `${x}px`;
        cursor.style.top = `${y}px`;
    } else {
        cursor.classList.remove('active');
    }
}

function createWindVFX(direction) { // -1 left, 1 right
    const vfxContainer = document.getElementById('vfx-container');
    const line = document.createElement('div');
    line.classList.add('wind-line');

    // Add directional class
    if (direction === 1) {
        line.classList.add('right');
    } else {
        line.classList.add('left');
    }

    // Random vertical position
    const y = Math.random() * window.innerHeight;
    // Start from left or right edge depending on direction
    const startX = direction === 1 ? -100 : window.innerWidth + 100;

    line.style.top = `${y}px`;
    line.style.left = `${startX}px`;

    vfxContainer.appendChild(line);

    // Cleanup
    setTimeout(() => line.remove(), 1000);
}


function startPhysics() {
    // 1. Setup Matter.js Engine
    engine = Engine.create();
    // Increase iterations for better collision accuracy (prevents tunneling)
    engine.positionIterations = 10;
    engine.velocityIterations = 8;
    const world = engine.world;

    // ZERO GRAVITY (Floating in space)
    engine.gravity.y = 0;
    engine.gravity.x = 0;

    // 2. Get elements (Letters AND Logo Icon)
    const elementsToFall = document.querySelectorAll('.letter, .logo-icon');

    // Create bodies for each element
    const bodies = Array.from(elementsToFall).map(el => {
        const rect = el.getBoundingClientRect();

        // Create a body that matches the element's position and size
        const body = Bodies.rectangle(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
            rect.width,
            rect.height,
            {
                restitution: 0.95, // High bounce (elastic collisions)
                friction: 0.002,   // Very low friction
                frictionAir: 0.005, // Slight air resistance to prevent infinite speed
                render: { opacity: 0 }
            }
        );

        // Store reference to DOM element in the body
        body.domElement = el;

        // Set initial style for DOM element to be absolute positioned
        el.style.position = 'absolute';
        el.style.left = '0px';
        el.style.top = '0px';
        el.style.width = `${rect.width}px`;
        el.style.height = `${rect.height}px`;
        el.style.margin = '0';

        // APPLY RANDOM INITIAL DRIFT
        // Random direction and slight speed
        const speed = 2 + Math.random() * 3; // Speed between 2 and 5
        const angle = Math.random() * Math.PI * 2;

        Body.setVelocity(body, {
            x: Math.cos(angle) * speed,
            y: Math.sin(angle) * speed
        });

        // Add a tiny random rotation too
        Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.05);

        return body;
    });

    Composite.add(world, bodies);

    // --- Dynamic Wall Creation ---
    const updateWalls = () => {
        // Remove existing walls if they exist
        if (currentWalls.length > 0) {
            Composite.remove(world, currentWalls);
        }

        const width = window.innerWidth;
        const height = window.innerHeight;
        const wallThickness = 1000; // Thicker walls to prevent tunneling

        currentWalls = [
            Bodies.rectangle(width / 2, height + wallThickness / 2, width, wallThickness, { isStatic: true }), // Floor
            Bodies.rectangle(width / 2, -wallThickness / 2, width, wallThickness, { isStatic: true }), // Ceiling
            Bodies.rectangle(width + wallThickness / 2, height / 2, wallThickness, height, { isStatic: true }), // Right
            Bodies.rectangle(-wallThickness / 2, height / 2, wallThickness, height, { isStatic: true }) // Left
        ];

        Composite.add(world, currentWalls);
    };

    // Create initial walls
    updateWalls();

    // Update walls on resize
    window.addEventListener('resize', updateWalls);
    // ----------------------------

    // 3. Run the engine
    runner = Runner.create();
    Runner.run(runner, engine);

    // 4. Update loop to sync DOM with Physics AND Handle Chaos
    Events.on(engine, 'afterUpdate', () => {

        // --- CHAOS MODES LOGIC ---
        const windStrength = 0.002;
        const blackHoleStrength = 0.005;

        // Vfx State Update
        updateBlackHoleVFX(isSpacePressed, mousePosition.x, mousePosition.y);

        // Wind VFX Random Spawner
        if (isLeftPressed && Math.random() > 0.8) createWindVFX(-1);
        if (isRightPressed && Math.random() > 0.8) createWindVFX(1);


        bodies.forEach(body => {
            // Solar Wind (Arrows)
            if (isLeftPressed) {
                Body.applyForce(body, body.position, { x: -windStrength, y: 0 });
            }
            if (isRightPressed) {
                Body.applyForce(body, body.position, { x: windStrength, y: 0 });
            }

            // Black Hole (Spacebar)
            if (isSpacePressed) {
                const forceVector = Vector.sub(mousePosition, body.position);
                const normalized = Vector.normalise(forceVector);
                Body.applyForce(body, body.position, {
                    x: normalized.x * blackHoleStrength,
                    y: normalized.y * blackHoleStrength
                });
            }

            const el = body.domElement;
            if (el) {
                // FAILSAFE: Clamp position to window bounds
                // If a body tunnels out, force it back in
                let { x, y } = body.position;
                let clamped = false;

                const buffer = 50; // Distance from edge to reset to

                if (x < 0) { x = buffer; clamped = true; }
                if (x > window.innerWidth) { x = window.innerWidth - buffer; clamped = true; }
                if (y < 0) { y = buffer; clamped = true; }
                if (y > window.innerHeight) { y = window.innerHeight - buffer; clamped = true; }

                if (clamped) {
                    Body.setPosition(body, { x, y });
                    Body.setVelocity(body, { x: 0, y: 0 }); // Kill velocity to stop it flying out again
                }

                const angle = body.angle;

                // Sync position
                el.style.transform = `translate(${x - el.offsetWidth / 2}px, ${y - el.offsetHeight / 2}px) rotate(${angle}rad)`;
            }
        });
    });

    // 5. Add Mouse Interaction
    const mouse = Mouse.create(document.body);
    const mouseConstraint = MouseConstraint.create(engine, {
        mouse: mouse,
        constraint: {
            stiffness: 0.2,
            render: {
                visible: false
            }
        }
    });

    Composite.add(world, mouseConstraint);
}

// Start
init();
