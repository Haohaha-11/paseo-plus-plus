我的工作台 brings the Haoceanlab personal workbench into Paseo as a native screen with its own in-app pages.

The home page, top to bottom: a bar with the date, the time and a settings button (pressing the date unfolds a phone-style month calendar with Feishu calendar events and the Feishu diary's to-dos for the chosen day); the lighthouse banner, whose avatar opens a profile card with the personal homepage and links; Today (the diary's plan and today's Feishu events); Input (AI morning brief, IELTS, music theory, each opening its own page inside Paseo); Distill (people worth learning from, and topics moving from learning to understanding to using); Output (social accounts; GitHub and Bilibili follower counts sync on their own, the rest are entered by hand); Self (Digital Me and finance); and Projects, left open.

The morning brief page is a picture magazine: each story carries its article's share picture, or for arXiv papers the paper's first figure. The settings page holds the model API key (pre-filled with dsh's Bailian key), models, schedule, the connection to the Mac, banner text, Feishu links, budget and social accounts.

Slash commands work in any workspace composer and are never sent to the agent: /spend 38 午饭 微信, /income 2500 生活费, /note an idea, /clue a link.

Setup: the Haoceanlab web app must be running and reachable from this machine, for example over Tailscale. Enter its address and passcode in the workbench settings. The passcode is stored only in this daemon's plugin settings and is sent only to that address. Requires Paseo 0.17.6 or later.
