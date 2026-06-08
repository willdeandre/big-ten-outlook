import { playerAvatar } from "@/lib/assets";
import { Avatar } from "./Avatar";

// Server component: resolves a player's ESPN headshot (with team-logo fallback)
// and team accent color, then hands plain strings to the client <Avatar>.
export function PlayerAvatar({
  name,
  team,
  size = 36,
  rounded = "full",
  className = "",
}: {
  name: string;
  team?: string;
  size?: number;
  rounded?: "full" | "lg";
  className?: string;
}) {
  const a = playerAvatar(name, team);
  return (
    <Avatar
      name={name}
      src={a.src}
      // if a headshot is showing, fall back to the logo on error; otherwise
      // the logo is already the primary src and the next fallback is initials
      fallbackSrc={a.headshot ? a.logo : null}
      color={a.color}
      size={size}
      rounded={rounded}
      className={className}
    />
  );
}
