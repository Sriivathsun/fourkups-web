// Physics engine module aliases
const Engine = Matter.Engine,
    Render = Matter.Render,
    Runner = Matter.Runner,
    Bodies = Matter.Bodies,
    Composite = Matter.Composite,
    Mouse = Matter.Mouse,
    MouseConstraint = Matter.MouseConstraint,
    Events = Matter.Events,
    Body = Matter.Body;

let engine;
let runner;
let isGravityActive = false;

// Store walls globally to update them on resize
let currentWalls = [];

// Initialize the app
function init() {
    // Add event listener to trigger gravity (Click only)
    document.addEventListener('click', triggerGravity);
}

function triggerGravity() {
    if (isGravityActive) return;
    isGravityActive = true;

    // Remove listener
    document.removeEventListener('click', triggerGravity);

    startPhysics();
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

    // 4. Update loop to sync DOM with Physics
    Events.on(engine, 'afterUpdate', () => {
        bodies.forEach(body => {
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
