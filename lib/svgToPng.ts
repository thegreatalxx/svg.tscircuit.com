import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { Resvg } from "@resvg/resvg-js"

export type SvgToPngOptions = {
  width?: number
  height?: number
  density?: number
}

const fallbackFontFamily = "DejaVu Sans"

// NOTE: For Node.js, resvg uses fontFiles (array of paths), not fontBuffers!
function findFontPath(): string | null {
  const fontPaths = [
    // 1. Bundled DejaVu Sans (best - has full Unicode including Ω, µ, π, etc.)
    join(process.cwd(), "lib/fonts/DejaVuSans.ttf"),
    // 2. Next.js bundled Noto Sans (fallback - limited to Latin characters)
    join(
      process.cwd(),
      "node_modules/next/dist/compiled/@vercel/og/noto-sans-v27-latin-regular.ttf",
    ),
  ]

  for (const fontPath of fontPaths) {
    try {
      if (existsSync(fontPath)) {
        console.log(`[svgToPng] Found font at: ${fontPath}`)
        return fontPath
      }
    } catch (error) {
      console.warn(`[svgToPng] Failed to check font at ${fontPath}:`, error)
    }
  }

  console.error("[svgToPng] Could not find any font file!")
  return null
}

const fontPath = findFontPath()
const fontBase64 = fontPath ? readFileSync(fontPath).toString("base64") : null

function injectFontFallbacks(svg: string): string {
  if (!fontBase64) return svg

  const fontStyle = `@font-face {
  font-family: '${fallbackFontFamily}';
  src: url('data:font/ttf;base64,${fontBase64}') format('truetype');
  font-weight: normal;
  font-style: normal;
}
text, tspan {
  font-family: '${fallbackFontFamily}', Arial, sans-serif !important;
}`

  if (svg.includes(fontStyle)) return svg

  return svg.replace(
    /<svg([^>]*)>/,
    `<svg$1><style><![CDATA[${fontStyle}]]></style>`,
  )
}

export async function svgToPng(
  svg: string,
  options: SvgToPngOptions,
): Promise<ArrayBuffer> {
  const processedSvg = injectFontFallbacks(svg)

  // Resvg options
  const resvgOptions: any = {
    fitTo: {
      mode: "original",
    },
  }

  // Add font configuration
  if (fontPath) {
    resvgOptions.font = {
      fontFiles: [fontPath],
      loadSystemFonts: false, // Use only bundled font for consistent rendering
    }
  } else {
    console.warn("[svgToPng] No custom font found - may not render correctly!")
  }

  // Apply density scaling if specified
  if (options.density) {
    const scaleFactor = options.density / 72 // Convert DPI to scale factor (72 DPI is default)
    resvgOptions.fitTo = {
      mode: "zoom",
      value: scaleFactor,
    }
  }

  // Apply width/height if specified
  if (options.width || options.height) {
    if (options.width && options.height) {
      resvgOptions.fitTo = {
        mode: "width",
        value: options.width,
      }
    } else if (options.width) {
      resvgOptions.fitTo = {
        mode: "width",
        value: options.width,
      }
    } else if (options.height) {
      resvgOptions.fitTo = {
        mode: "height",
        value: options.height,
      }
    }
  }

  // Render SVG to PNG using Resvg
  const resvg = new Resvg(processedSvg, resvgOptions)
  const pngData = resvg.render()
  const pngBuffer = pngData.asPng()

  const arrayBuffer = new ArrayBuffer(pngBuffer.byteLength)
  new Uint8Array(arrayBuffer).set(pngBuffer)

  return arrayBuffer
}
