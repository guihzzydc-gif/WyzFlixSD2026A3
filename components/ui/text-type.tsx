import { useState, useEffect, useRef, type CSSProperties } from 'react';

export interface TextTypeProps {
  text: string;
  speed?: number;
  initialDelay?: number;
  waitTime?: number;
  deleteSpeed?: number;
  loop?: boolean;
  cursor?: boolean;
  cursorChar?: string;
  cursorBlinkSpeed?: number;
  className?: string;
  style?: CSSProperties;
}

const TextType = ({
  text,
  speed = 60,
  initialDelay = 0,
  waitTime = 2000,
  deleteSpeed = 40,
  loop = false,
  cursor = true,
  cursorChar = '|',
  cursorBlinkSpeed = 530,
  className = '',
  style = {}
}: TextTypeProps) => {
  const [displayedText, setDisplayedText] = useState('');
  const [showCursor, setShowCursor] = useState(cursor);
  const [phase, setPhase] = useState<'typing' | 'waiting' | 'deleting' | 'done'>('typing');
  const indexRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cursorTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Cursor blink
  useEffect(() => {
    if (!cursor) return;
    let visible = true;
    cursorTimerRef.current = setInterval(() => {
      visible = !visible;
      setShowCursor(visible);
    }, cursorBlinkSpeed);
    return () => {
      if (cursorTimerRef.current) clearInterval(cursorTimerRef.current);
    };
  }, [cursor, cursorBlinkSpeed]);

  // Typing logic
  useEffect(() => {
    indexRef.current = 0;
    setDisplayedText('');
    setPhase('typing');

    const startTyping = () => {
      const typeNext = () => {
        if (indexRef.current < text.length) {
          setDisplayedText(text.slice(0, indexRef.current + 1));
          indexRef.current++;
          timerRef.current = setTimeout(typeNext, speed);
        } else {
          if (loop) {
            setPhase('waiting');
            timerRef.current = setTimeout(() => {
              setPhase('deleting');
              const deleteNext = () => {
                if (indexRef.current > 0) {
                  indexRef.current--;
                  setDisplayedText(text.slice(0, indexRef.current));
                  timerRef.current = setTimeout(deleteNext, deleteSpeed);
                } else {
                  setPhase('typing');
                  indexRef.current = 0;
                  timerRef.current = setTimeout(typeNext, speed);
                }
              };
              deleteNext();
            }, waitTime);
          } else {
            setPhase('done');
          }
        }
      };
      typeNext();
    };

    timerRef.current = setTimeout(startTyping, initialDelay);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [text, speed, initialDelay, waitTime, deleteSpeed, loop]);

  return (
    <span className={className} style={style}>
      {displayedText}
      {cursor && (
        <span
          style={{
            opacity: showCursor ? 1 : 0,
            transition: `opacity ${cursorBlinkSpeed / 2}ms`,
            marginLeft: '1px',
            color: 'currentColor'
          }}
        >
          {cursorChar}
        </span>
      )}
    </span>
  );
};

export default TextType;
