import { MouseEventHandler, useState } from 'react';
import { Link } from '@remix-run/react';
import { Text } from '@radix-ui/themes';
import { proseLinkClass } from '~/utils/styles';

/** 24px task artwork beside a task name; unmounts if the guessed wiki image 404s. */
export function TaskArt({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return null;
  }
  return (
    <img
      src={src}
      alt=""
      aria-hidden
      width={24}
      height={24}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-6 w-6 shrink-0 object-contain [image-rendering:pixelated]"
    />
  );
}

/** A member's name: red and linked when the clan records know them, else gray. */
export function MemberName({
  memberId,
  memberName,
  onClick,
}: {
  memberId: string | null;
  memberName: string | null;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}) {
  if (memberId && memberName) {
    return (
      <Link
        to={`/users/${memberId}`}
        className={`text-sm ${proseLinkClass}`}
        onClick={onClick}
      >
        {memberName}
      </Link>
    );
  }
  return (
    <Text size="2" className="text-gray-500">
      {memberName ?? 'Unknown'}
    </Text>
  );
}
