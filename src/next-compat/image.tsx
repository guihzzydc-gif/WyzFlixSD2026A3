import type { CSSProperties, ImgHTMLAttributes } from "react";

type StaticImageData = { src: string; width?: number; height?: number };

interface ImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> {
  src: string | StaticImageData;
  alt: string;
  fill?: boolean;
  priority?: boolean;
  unoptimized?: boolean;
  quality?: number;
  sizes?: string;
}

export default function Image({
  src,
  alt,
  fill,
  priority: _priority,
  unoptimized: _unoptimized,
  quality: _quality,
  sizes: _sizes,
  style,
  className,
  ...rest
}: ImageProps) {
  const resolvedSrc = typeof src === "string" ? src : src?.src || "";
  const fillStyle: CSSProperties | undefined = fill
    ? { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", ...style }
    : style;

  return <img src={resolvedSrc} alt={alt} className={className} style={fillStyle} {...rest} />;
}

