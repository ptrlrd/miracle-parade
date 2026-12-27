IDS = {
    name: str(100_000_000_000_000_001 + number)
    for number, name in enumerate(
        ("member", "other", "newcomer", "nobody", "stranger", "admin", "editor")
    )
}


def signs_in(login):
    def do(role, name=None):
        return login(role, name, discord_id=IDS[name or role])

    return do
