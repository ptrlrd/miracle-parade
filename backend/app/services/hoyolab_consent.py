DISCORD_CONSENT_VERSION = 1

DISCORD_CONSENT_PARTS = (
    "**Link your HoYoLAB account here**",
    "Mobai can do your Petit Planet daily check-in for you. To do that, it needs the cookies that "
    "keep you signed in to HoYoLAB. Please read this first.",
    "**What we store:** your three HoYoLAB check-in cookies, encrypted on our server, plus your "
    "UID, server and check-in results. If you have no Miracle Parade account yet, we make one "
    "with your Discord ID and username. We never ask for your email or password.",
    "**What the cookies can do:** they work like a signed-in browser. Anyone who got hold of them "
    "could act as you on HoYoLAB. We use them only to find your Petit Planet account and check "
    "in.",
    "**Linking in Discord:** your cookies go through Discord to Mobai, which sends them to our "
    "server and keeps no copy. Linking on the website avoids that.",
    "**The risk:** this automates your HoYoverse account. HoYoverse has not approved it and could "
    "limit or ban accounts that use it. You use it at your own risk.",
    "**Stopping:** `/hoyolab unlink` deletes your cookies from our database right away. It does "
    "not sign you out of HoYoLAB.",
    "This turns on the daily check-in only. Redeeming codes needs linking on the website.",
    "Miracle Parade and Mobai are fan projects and are not affiliated with HoYoverse.",
    "By continuing, you confirm that you understand what is stored, that this automates your "
    "HoYoverse account at your own risk, and that it is your own account.",
)
DISCORD_CONSENT_TEXT = "\n\n".join(DISCORD_CONSENT_PARTS)
