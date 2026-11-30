# WhatIf

WhatIf opens on the first-person Circuit Bench. Add parts and wires from the toolbar,
select a wire end, then select a terminal. Use **Remove items** to take a part or
wire off the bench, or **Reset bench** to clear the circuit. Removing a part
leaves its wire ends loose for reuse. Switch between POV, Overhead and Orbit
without resetting the experiment. Earth–Moon Cricket is a separate destination.

Choose **Multimeter**, then select the red probe and a terminal. Repeat with
the black probe. The DC reading updates as you change the circuit. You can
also type or say “Measure voltage across Battery 1.” When the terminals are
on separate circuits, the display says **No shared reference**.

## Start without credentials

```sh
npm ci
npm run dev
```

Open http://localhost:3000. The circuit simulator, cursor controls and supported typed
commands work without a backend or `.env` file. Basic voice uses the browser's speech
recognition where available. Browser recognition may use the browser vendor's service.

```sh
node --test tests/*.test.ts
npm run build
```

## Optional Gemini Live

Use a Google Cloud project with Vertex AI access to the configured Live model and
Application Default Credentials (ADC) authorized to use that project. Keep credentials
on the server. The gateway is intended for local use and binds to loopback in this
example. Add authentication and rate limits before making it publicly accessible.

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install -r server/requirements.txt
gcloud auth application-default login
export GOOGLE_CLOUD_PROJECT="your-project-id"
uvicorn server.live:app --host 127.0.0.1 --port 8000 --ws-max-size 65536
```

Keep Vite running on port 3000. Choose **Gemini Live**, press **Speak**, and press
**Stop** after the command. In this mode, mic audio is sent to Google. If the gateway
is unavailable, choose **Basic voice** or use the typed and cursor controls.
The gateway defaults to `us-central1` and `gemini-3.8-live`; see `.env.example`
for the optional shell variables. The gateway can also serve an existing production
build in `dist/` on the same origin.

```sh
python -m unittest server.test_live
```

### Spoken acceptance checks

Run the 10 prompts in each language with a real microphone. Start with the required
parts and reset or restore the stated wiring between cases. Check the resulting
circuit, not just the transcript. Note the delay between pressing Stop and the
bench updating. The 30-prompt set is a live-provider check.

| Expected result | English | Hindi | Hinglish |
| --- | --- | --- | --- |
| Add two wires | Add two more wires. | दो और तार रख दो। | Do aur wires add karo. |
| Add one switch | Put one switch on the bench. | मेज़ पर एक स्विच रख दो। | Bench pe ek switch rakh do. |
| Wire 2 end B connects to battery negative | Connect wire two’s B end to the battery’s negative terminal. | दूसरे तार का बी सिरा बैटरी के ऋणात्मक टर्मिनल से जोड़ो। | Wire two ka B end battery ke negative se jodo. |
| Wire 2 end B is detached | Disconnect end B of wire two. | दूसरे तार का बी सिरा निकाल दो। | Wire two ka B end nikaal do. |
| Close Switch 1, fan spins and bulb stays lit | Turn on switch one. | पहला स्विच चालू करो। | Switch one on kar do. |
| Open Switch 1, fan stops and bulb stays lit | Turn off switch one. | पहला स्विच बंद करो। | Switch one off kar do. |
| Overhead with circuit unchanged | Show me from above. | ऊपर से दिखाओ। | Upar se view dikhao. |
| POV with circuit unchanged | Back to my view. | वापस मेरे नज़रिए से दिखाओ। | Mere POV pe wapas jao. |
| Ask which bulb, with two bulbs present | Connect that bulb. | उस बल्ब को जोड़ो। | Woh bulb connect kar do. |
| From unwired parts and five wires, power both branches with only the fan switched | Power the bulb and fan from the battery, with the switch controlling only the fan. | बैटरी से दोनों चलाओ, लेकिन स्विच से सिर्फ़ पंखा चले और रुके। | Bulb aur fan dono chalao, but switch se sirf fan control ho. |
