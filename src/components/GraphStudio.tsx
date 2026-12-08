import React, { useState, useRef, useEffect, useCallback } from 'react';
import { mathCore } from '../engine/mathCore';
import {
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Download,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  AlertTriangle,
  Move,
  Shapes,
  Waves,
  Maximize2
} from 'lucide-react';

export type CurveKind = 'explicit-y' | 'explicit-x' | 'implicit';

export interface PlotFunction {
  id: string;
  rawExpr: string;
  kind: CurveKind;
  expr: string;
  label: string;
  color: string;
  visible: boolean;
}

const COLOR_PALETTE = [
  '#38bdf8', // Sky Blue
  '#34d399', // Emerald
  '#fbbf24', // Amber
  '#f43f5e', // Rose
  '#a855f7', // Purple
  '#06b6d4', // Cyan
  '#f97316', // Orange
  '#ec4899', // Pink
];

// Curated Mathematical Presets across Trigonometry, Conics, and Geometry
const PRESET_GROUPS = [
  {
    category: 'Trigonometric Curves',
    icon: 'wave',
    items: [
      { label: 'sin(x)', expr: 'sin(x)', desc: 'Standard Sine wave' },
      { label: 'cos(x)', expr: 'cos(x)', desc: 'Cosine wave' },
      { label: 'tan(x)', expr: 'tan(x)', desc: 'Tangent curve with π/2 asymptotes' },
      { label: 'cot(x)', expr: 'cot(x)', desc: 'Cotangent curve (1/tan x)' },
      { label: 'sec(x)', expr: 'sec(x)', desc: 'Secant curve (1/cos x)' },
      { label: 'csc(x)', expr: 'csc(x)', desc: 'Cosecant curve (1/sin x)' },
    ],
  },
  {
    category: 'Conic Sections & Conics',
    icon: 'shape',
    items: [
      { label: 'Circle: x² + y² = 25', expr: 'x^2 + y^2 = 25', desc: 'Circle (center 0,0, radius 5)' },
      { label: 'Ellipse: x²/25 + y²/9 = 1', expr: 'x^2/25 + y^2/9 = 1', desc: 'Standard Ellipse (a=5, b=3)' },
      { label: 'Parabola (Vertical): y = x² - 4', expr: 'y = x^2 - 4', desc: 'Vertical Parabola' },
      { label: 'Parabola (Horizontal): y² = 4x', expr: 'y^2 = 4*x', desc: 'Horizontal Parabola opening right' },
      { label: 'Hyperbola: x²/9 - y²/16 = 1', expr: 'x^2/9 - y^2/16 = 1', desc: 'Horizontal Hyperbola' },
      { label: 'Rect. Hyperbola: xy = 4', expr: 'x*y = 4', desc: 'Rectangular Hyperbola in quadrants I & III' },
    ],
  },
  {
    category: 'Lines & Geometrical Shapes',
    icon: 'line',
    items: [
      { label: 'Line: 2x + 3y = 6', expr: '2*x + 3*y = 6', desc: 'Linear Equation in standard form' },
      { label: 'Line: y = 2x - 3', expr: 'y = 2*x - 3', desc: 'Slope-intercept straight line' },
      { label: 'Vertical Line: x = 3', expr: 'x = 3', desc: 'Vertical Straight Line' },
      { label: 'Horizontal Line: y = -2', expr: 'y = -2', desc: 'Horizontal Straight Line' },
      { label: 'Diamond: |x| + |y| = 5', expr: '|x| + |y| = 5', desc: 'Rhombus / Diamond boundary' },
      { label: 'V-Shape: y = |x|', expr: 'y = abs(x)', desc: 'Absolute Value Curve' },
    ],
  },
];

export const GraphStudio: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Initial Starter Curves (featuring Trig and Conic Geometrical Shapes)
  const [functions, setFunctions] = useState<PlotFunction[]>([
    {
      id: '1',
      rawExpr: 'sin(x)',
      kind: 'explicit-y',
      expr: 'sin(x)',
      label: 'y = sin(x)',
      color: '#38bdf8',
      visible: true,
    },
    {
      id: '2',
      rawExpr: 'x^2 + y^2 = 25',
      kind: 'implicit',
      expr: '(x^2 + y^2) - (25)',
      label: 'x² + y² = 25 (Circle)',
      color: '#34d399',
      visible: true,
    },
    {
      id: '3',
      rawExpr: 'x^2/25 + y^2/9 = 1',
      kind: 'implicit',
      expr: '(x^2/25 + y^2/9) - (1)',
      label: 'x²/25 + y²/9 = 1 (Ellipse)',
      color: '#fbbf24',
      visible: true,
    },
    {
      id: '4',
      rawExpr: 'tan(x)',
      kind: 'explicit-y',
      expr: 'tan(x)',
      label: 'y = tan(x)',
      color: '#f43f5e',
      visible: false,
    },
  ]);

  const [newExpr, setNewExpr] = useState<string>('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [activePresetTab, setActivePresetTab] = useState<number>(0);

  // Angle unit for graphing: 'radians' (mathematical standard for trig) or 'degrees'
  const [angleMode, setAngleMode] = useState<'radians' | 'degrees'>('radians');

  // Plot Ranges
  const [xMin, setXMin] = useState<number>(-10);
  const [xMax, setXMax] = useState<number>(10);
  const [yMin, setYMin] = useState<number>(-6);
  const [yMax, setYMax] = useState<number>(6);

  // Mouse interaction state (crosshair & pan)
  const [hoverCoord, setHoverCoord] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ clientX: number; clientY: number; xMin: number; xMax: number; yMin: number; yMax: number } | null>(null);

  /**
   * Parse and classify any mathematical equation or geometric formula:
   * Handles explicit y=f(x), explicit x=g(y), and implicit F(x, y) = 0
   */
  const parseEquation = useCallback((raw: string): { kind: CurveKind; expr: string; label: string } => {
    let s = raw.trim();
    // Normalize basic symbols
    s = s.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/');
    s = s.replace(/²/g, '^2').replace(/³/g, '^3').replace(/π/g, 'pi');
    // Strip leading function notations like f(x)=, g(x)=
    s = s.replace(/^[a-zA-Z](?:\([a-zA-Z]\))?\s*=\s*/, '');
    s = mathCore.autoCloseBrackets(s);

    // Check if equation has equality sign '=' or '=='
    if (s.includes('=') && !s.includes('<=') && !s.includes('>=') && !s.includes('!=')) {
      const parts = s.split(/={1,2}/);
      if (parts.length === 2) {
        const left = parts[0].trim();
        const right = parts[1].trim();

        const leftLower = left.toLowerCase();
        const rightLower = right.toLowerCase();
        const rightHasY = /\by\b/i.test(right);
        const leftHasY = /\by\b/i.test(left);
        const rightHasX = /\bx\b/i.test(right);
        const leftHasX = /\bx\b/i.test(left);

        // Case 1: y = f(x)
        if (leftLower === 'y' && !rightHasY) {
          return { kind: 'explicit-y', expr: right, label: `y = ${right}` };
        }
        if (rightLower === 'y' && !leftHasY) {
          return { kind: 'explicit-y', expr: left, label: `y = ${left}` };
        }

        // Case 2: x = g(y)
        if (leftLower === 'x' && !rightHasX) {
          return { kind: 'explicit-x', expr: right, label: `x = ${right}` };
        }
        if (rightLower === 'x' && !leftHasX) {
          return { kind: 'explicit-x', expr: left, label: `x = ${left}` };
        }

        // Case 3: Implicit Equation: F(x, y) = (left) - (right) = 0
        return {
          kind: 'implicit',
          expr: `(${left}) - (${right})`,
          label: s,
        };
      }
    }

    // No equality sign:
    const hasY = /\by\b/i.test(s);
    const hasX = /\bx\b/i.test(s);

    if (hasY && hasX) {
      // e.g. x^2 + y^2 - 25
      return { kind: 'implicit', expr: s, label: `${s} = 0` };
    }
    if (hasY && !hasX) {
      // e.g. y^2 - 4 -> x = y^2 - 4
      return { kind: 'explicit-x', expr: s, label: `x = ${s}` };
    }

    // Default: explicit y = f(x)
    return { kind: 'explicit-y', expr: s, label: `y = ${s}` };
  }, []);

  // Render Graph on Canvas
  const drawGraph = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Determine dimensions with fallbacks
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(rect.width, canvas.clientWidth || 600);
    const height = Math.max(rect.height, canvas.clientHeight || 450);

    if (width <= 0 || height <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Deep graphite canvas background
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, width, height);

    // Coordinate conversion utilities
    const toScreenX = (x: number) => ((x - xMin) / (xMax - xMin)) * width;
    const toScreenY = (y: number) => height - ((y - yMin) / (yMax - yMin)) * height;

    // Grid lines & labels
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#1e293b';
    ctx.font = '10px monospace';
    ctx.fillStyle = '#64748b';

    // Grid X
    const xRange = Math.max(xMax - xMin, 1e-6);
    const xStep = Math.pow(10, Math.floor(Math.log10(xRange))) / (xRange > 20 ? 1 : 2);
    const startX = Math.floor(xMin / xStep) * xStep;

    for (let x = startX; x <= xMax; x += xStep) {
      const sx = toScreenX(x);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
      ctx.stroke();

      if (Math.abs(x) > 1e-6) {
        ctx.fillText(x.toFixed(xStep < 1 ? 2 : 0), sx + 3, Math.min(Math.max(toScreenY(0) + 12, 14), height - 4));
      }
    }

    // Grid Y
    const yRange = Math.max(yMax - yMin, 1e-6);
    const yStep = Math.pow(10, Math.floor(Math.log10(yRange))) / (yRange > 15 ? 1 : 2);
    const startY = Math.floor(yMin / yStep) * yStep;

    for (let y = startY; y <= yMax; y += yStep) {
      const sy = toScreenY(y);
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
      ctx.stroke();

      if (Math.abs(y) > 1e-6) {
        ctx.fillText(y.toFixed(yStep < 1 ? 2 : 0), Math.min(Math.max(toScreenX(0) + 4, 4), width - 30), sy - 3);
      }
    }

    // Major Axes lines
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#475569';

    // X-axis
    const yZero = toScreenY(0);
    ctx.beginPath();
    ctx.moveTo(0, yZero);
    ctx.lineTo(width, yZero);
    ctx.stroke();

    // Y-axis
    const xZero = toScreenX(0);
    ctx.beginPath();
    ctx.moveTo(xZero, 0);
    ctx.lineTo(xZero, height);
    ctx.stroke();

    // -------------------------------------------------------------
    // RENDER CURVES (Explicit-Y, Explicit-X, and Marching Squares Implicit)
    // -------------------------------------------------------------
    functions.forEach((fn) => {
      if (!fn.visible || !fn.expr.trim()) return;

      ctx.lineWidth = 2.2;
      ctx.strokeStyle = fn.color;

      if (fn.kind === 'explicit-y') {
        // High-resolution 1D sampling for y = f(x) (1000-2000 points)
        const numSamples = Math.min(Math.max(Math.floor(width * 2), 600), 2400);
        const dx = (xMax - xMin) / numSamples;
        ctx.beginPath();
        let isDrawing = false;
        let prevY = 0;

        for (let i = 0; i <= numSamples; i++) {
          const x = xMin + i * dx;
          try {
            const y = mathCore.evaluate(fn.expr, { x, X: x }, { angleUnit: angleMode });

            if (isNaN(y) || !isFinite(y)) {
              isDrawing = false;
              continue;
            }

            // Asymptote jump check (e.g. tan, cot, sec, csc, 1/x)
            if (isDrawing && Math.abs(y - prevY) > (yMax - yMin) * 3 && (y * prevY < 0 || Math.abs(y) > (yMax - yMin))) {
              isDrawing = false;
            }

            const sx = toScreenX(x);
            const sy = toScreenY(y);

            if (!isDrawing) {
              ctx.moveTo(sx, sy);
              isDrawing = true;
            } else {
              ctx.lineTo(sx, sy);
            }
            prevY = y;
          } catch {
            isDrawing = false;
          }
        }
        ctx.stroke();
      } else if (fn.kind === 'explicit-x') {
        // High-resolution 1D sampling for x = g(y) (vertical lines, horizontal parabolas)
        const numSamples = Math.min(Math.max(Math.floor(height * 2), 600), 2400);
        const dy = (yMax - yMin) / numSamples;
        ctx.beginPath();
        let isDrawing = false;
        let prevX = 0;

        for (let j = 0; j <= numSamples; j++) {
          const y = yMin + j * dy;
          try {
            const x = mathCore.evaluate(fn.expr, { y, Y: y }, { angleUnit: angleMode });

            if (isNaN(x) || !isFinite(x)) {
              isDrawing = false;
              continue;
            }

            // Asymptote jump check
            if (isDrawing && Math.abs(x - prevX) > (xMax - xMin) * 3 && (x * prevX < 0 || Math.abs(x) > (xMax - xMin))) {
              isDrawing = false;
            }

            const sx = toScreenX(x);
            const sy = toScreenY(y);

            if (!isDrawing) {
              ctx.moveTo(sx, sy);
              isDrawing = true;
            } else {
              ctx.lineTo(sx, sy);
            }
            prevX = x;
          } catch {
            isDrawing = false;
          }
        }
        ctx.stroke();
      } else if (fn.kind === 'implicit') {
        // Marching Squares Algorithm for F(x, y) = 0 (Circles, Ellipses, Hyperbolas, Conics, General Implicit)
        const cols = 160;
        const rows = 120;
        const dx = (xMax - xMin) / cols;
        const dy = (yMax - yMin) / rows;

        // Precompute grid sample values
        const grid: number[][] = [];
        for (let i = 0; i <= cols; i++) {
          grid[i] = [];
          const x = xMin + i * dx;
          for (let j = 0; j <= rows; j++) {
            const y = yMin + j * dy;
            try {
              const val = mathCore.evaluate(fn.expr, { x, X: x, y, Y: y }, { angleUnit: angleMode });
              grid[i][j] = isNaN(val) ? 0 : val;
            } catch {
              grid[i][j] = 0;
            }
          }
        }

        ctx.beginPath();

        // Process each marching square cell
        for (let i = 0; i < cols; i++) {
          const x0 = xMin + i * dx;
          const x1 = x0 + dx;

          for (let j = 0; j < rows; j++) {
            const y0 = yMin + j * dy;
            const y1 = y0 + dy;

            // 4 cell corners
            const v0 = grid[i][j];         // Bottom-Left
            const v1 = grid[i + 1][j];     // Bottom-Right
            const v2 = grid[i + 1][j + 1]; // Top-Right
            const v3 = grid[i][j + 1];     // Top-Left

            // 4-bit state mask
            let mask = 0;
            if (v0 > 0) mask |= 1;
            if (v1 > 0) mask |= 2;
            if (v2 > 0) mask |= 4;
            if (v3 > 0) mask |= 8;

            if (mask === 0 || mask === 15) continue;

            // Interpolated edge crossings
            const pBottom = {
              x: x0 + (Math.abs(v0) / (Math.abs(v0) + Math.abs(v1) || 1e-12)) * dx,
              y: y0,
            };
            const pRight = {
              x: x1,
              y: y0 + (Math.abs(v1) / (Math.abs(v1) + Math.abs(v2) || 1e-12)) * dy,
            };
            const pTop = {
              x: x0 + (Math.abs(v3) / (Math.abs(v3) + Math.abs(v2) || 1e-12)) * dx,
              y: y1,
            };
            const pLeft = {
              x: x0,
              y: y0 + (Math.abs(v0) / (Math.abs(v0) + Math.abs(v3) || 1e-12)) * dy,
            };

            const drawSegment = (pA: { x: number; y: number }, pB: { x: number; y: number }) => {
              ctx.moveTo(toScreenX(pA.x), toScreenY(pA.y));
              ctx.lineTo(toScreenX(pB.x), toScreenY(pB.y));
            };

            switch (mask) {
              case 1:
              case 14:
                drawSegment(pLeft, pBottom);
                break;
              case 2:
              case 13:
                drawSegment(pBottom, pRight);
                break;
              case 3:
              case 12:
                drawSegment(pLeft, pRight);
                break;
              case 4:
              case 11:
                drawSegment(pRight, pTop);
                break;
              case 5:
                drawSegment(pLeft, pTop);
                drawSegment(pBottom, pRight);
                break;
              case 6:
              case 9:
                drawSegment(pBottom, pTop);
                break;
              case 7:
              case 8:
                drawSegment(pLeft, pTop);
                break;
              case 10:
                drawSegment(pLeft, pBottom);
                drawSegment(pRight, pTop);
                break;
            }
          }
        }
        ctx.stroke();
      }
    });

    // Crosshair rendering
    if (hoverCoord) {
      const hx = toScreenX(hoverCoord.x);
      const hy = toScreenY(hoverCoord.y);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);

      ctx.beginPath();
      ctx.moveTo(hx, 0);
      ctx.lineTo(hx, height);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, hy);
      ctx.lineTo(width, hy);
      ctx.stroke();

      ctx.setLineDash([]);
    }

    ctx.restore();
  }, [xMin, xMax, yMin, yMax, functions, hoverCoord, angleMode]);

  // Redraw on state changes, window resize, and container mount
  useEffect(() => {
    drawGraph();

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ro = new ResizeObserver(() => {
      drawGraph();
    });
    ro.observe(canvas);

    const frameId = requestAnimationFrame(drawGraph);
    const timerId = setTimeout(drawGraph, 60);

    window.addEventListener('resize', drawGraph);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(timerId);
      ro.disconnect();
      window.removeEventListener('resize', drawGraph);
    };
  }, [drawGraph]);

  // Mouse & Touch interaction: Pan & Coordinates
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return; // Left click only
    setIsDragging(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      xMin,
      xMax,
      yMin,
      yMax,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    const x = xMin + (px / rect.width) * (xMax - xMin);
    const y = yMax - (py / rect.height) * (yMax - yMin);

    if (isDragging && dragStartRef.current) {
      const dxPixels = e.clientX - dragStartRef.current.clientX;
      const dyPixels = e.clientY - dragStartRef.current.clientY;

      const xSpan = dragStartRef.current.xMax - dragStartRef.current.xMin;
      const ySpan = dragStartRef.current.yMax - dragStartRef.current.yMin;

      const dxMath = (dxPixels / rect.width) * xSpan;
      const dyMath = (dyPixels / rect.height) * ySpan;

      setXMin(dragStartRef.current.xMin - dxMath);
      setXMax(dragStartRef.current.xMax - dxMath);
      setYMin(dragStartRef.current.yMin + dyMath);
      setYMax(dragStartRef.current.yMax + dyMath);
    } else {
      setHoverCoord({ x, y });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleMouseLeave = () => {
    setIsDragging(false);
    dragStartRef.current = null;
    setHoverCoord(null);
  };

  // Mouse Wheel Zoom centered at cursor
  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    const cursorX = xMin + (px / rect.width) * (xMax - xMin);
    const cursorY = yMax - (py / rect.height) * (yMax - yMin);

    const zoomFactor = e.deltaY < 0 ? 0.85 : 1.15;

    const newXMin = cursorX - (cursorX - xMin) * zoomFactor;
    const newXMax = cursorX + (xMax - cursorX) * zoomFactor;
    const newYMin = cursorY - (cursorY - yMin) * zoomFactor;
    const newYMax = cursorY + (yMax - cursorY) * zoomFactor;

    setXMin(newXMin);
    setXMax(newXMax);
    setYMin(newYMin);
    setYMax(newYMax);
  };

  const handleAddFunction = (exprToAdd?: string) => {
    setInputError(null);
    const candidate = exprToAdd || newExpr;
    if (!candidate.trim()) return;

    try {
      const parsed = parseEquation(candidate);

      // Validate that the equation is evaluatable
      let valid = false;
      const testPoints = [
        { x: 1, y: 1 },
        { x: 0, y: 0 },
        { x: 2, y: 3 },
        { x: -1, y: -2 },
        { x: 0.5, y: 0.5 },
      ];

      for (const pt of testPoints) {
        try {
          const val = mathCore.evaluate(
            parsed.expr,
            { x: pt.x, X: pt.x, y: pt.y, Y: pt.y },
            { angleUnit: angleMode }
          );
          if (!isNaN(val) && isFinite(val)) {
            valid = true;
            break;
          }
        } catch {
          // continue checking other test points
        }
      }

      if (!valid) {
        // Run once directly to catch specific syntax error
        mathCore.evaluate(parsed.expr, { x: 1, X: 1, y: 1, Y: 1 }, { angleUnit: angleMode });
      }

      const color = COLOR_PALETTE[functions.length % COLOR_PALETTE.length];
      const newPlot: PlotFunction = {
        id: Date.now().toString(),
        rawExpr: candidate,
        kind: parsed.kind,
        expr: parsed.expr,
        label: parsed.label,
        color,
        visible: true,
      };

      setFunctions((prev) => [...prev, newPlot]);
      if (!exprToAdd) setNewExpr('');
    } catch (err: unknown) {
      setInputError(mathCore.formatErrorMessage(err));
    }
  };

  const toggleVisibility = (id: string) => {
    setFunctions((prev) =>
      prev.map((f) => (f.id === id ? { ...f, visible: !f.visible } : f))
    );
  };

  const removeFunction = (id: string) => {
    setFunctions((prev) => prev.filter((f) => f.id !== id));
  };

  // Zoom controls
  const handleZoom = (factor: number) => {
    const xCenter = (xMin + xMax) / 2;
    const yCenter = (yMin + yMax) / 2;
    const xHalf = ((xMax - xMin) / 2) * factor;
    const yHalf = ((yMax - yMin) / 2) * factor;
    setXMin(xCenter - xHalf);
    setXMax(xCenter + xHalf);
    setYMin(yCenter - yHalf);
    setYMax(yCenter + yHalf);
  };

  const handleResetRanges = () => {
    setXMin(-10);
    setXMax(10);
    setYMin(-6);
    setYMax(6);
  };

  const handlePresetTrig = () => {
    setAngleMode('radians');
    setXMin(-Math.PI * 2);
    setXMax(Math.PI * 2);
    setYMin(-2.5);
    setYMax(2.5);
  };

  const handlePresetSquare = () => {
    setXMin(-10);
    setXMax(10);
    setYMin(-10);
    setYMax(10);
  };

  const handleExportPNG = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'MATHS_LAB_graph_plot.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div ref={containerRef} className="w-full flex-1 flex flex-col p-4 max-w-7xl mx-auto space-y-3 h-full overflow-hidden">
      {/* Studio Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-2.5 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-slate-100 font-mono flex items-center gap-2">
              <Shapes className="w-4 h-4 text-sky-400" />
              Graph Studio & 2D Curve Visualizer
            </h2>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-950 text-sky-400 border border-sky-800">
              Trig & Conics
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Real-time plotting for explicit functions, geometric shapes (circles, ellipses, parabolas, hyperbolas), straight lines, and full trigonometry
          </p>
        </div>

        {/* Action Toolbar */}
        <div className="flex items-center flex-wrap gap-2">
          {/* Angle Mode Toggle */}
          <div className="flex items-center bg-slate-900 border border-slate-700 rounded p-0.5 shadow-sm">
            <button
              onClick={() => setAngleMode('radians')}
              className={`px-2 py-1 text-[11px] font-mono font-semibold rounded transition-colors ${
                angleMode === 'radians'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Standard Radians (Recommended for continuous calculus & trig curves)"
            >
              RAD
            </button>
            <button
              onClick={() => setAngleMode('degrees')}
              className={`px-2 py-1 text-[11px] font-mono font-semibold rounded transition-colors ${
                angleMode === 'degrees'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Degrees Mode"
            >
              DEG
            </button>
          </div>

          <button
            onClick={() => handleZoom(0.8)}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700 transition-colors shadow-sm"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleZoom(1.25)}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700 transition-colors shadow-sm"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            onClick={handlePresetTrig}
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-xs font-mono border border-slate-700 transition-colors shadow-sm"
            title="Trig Window [-2π, 2π]"
          >
            [-2π, 2π]
          </button>
          <button
            onClick={handlePresetSquare}
            className="px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-xs font-mono border border-slate-700 transition-colors shadow-sm"
            title="Square Aspect [-10, 10]"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleResetRanges}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700 transition-colors shadow-sm"
            title="Reset Range to [-10, 10]"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={handleExportPNG}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded text-xs font-mono font-medium shadow-sm transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PNG</span>
          </button>
        </div>
      </div>

      {/* Main Canvas & Function List Split */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 flex-1 min-h-0 overflow-hidden">
        {/* Canvas Area */}
        <div className="lg:col-span-3 min-h-[440px] bg-slate-950 border-2 border-slate-800 rounded-xl relative overflow-hidden flex flex-col shadow-2xl">
          <canvas
            ref={canvasRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseLeave}
            onWheel={handleWheel}
            className={`w-full h-full block flex-1 ${isDragging ? 'cursor-grabbing' : 'cursor-crosshair'}`}
          />

          {/* Coordinate & Function Value Inspector Overlay */}
          <div className="absolute bottom-2.5 left-2.5 max-w-[90%] px-3 py-1.5 bg-slate-900/90 border border-slate-800 rounded-md text-[11px] font-mono text-slate-300 backdrop-blur-md pointer-events-none shadow-lg">
            {hoverCoord ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  X: <strong className="text-sky-400 font-semibold">{hoverCoord.x.toFixed(3)}</strong>
                </span>
                <span>
                  Y: <strong className="text-emerald-400 font-semibold">{hoverCoord.y.toFixed(3)}</strong>
                </span>
                {/* Real-time evaluation of visible curves at current coordinates */}
                {functions
                  .filter((fn) => fn.visible && fn.expr.trim())
                  .slice(0, 3)
                  .map((fn) => {
                    let displayVal = 'evaluating';
                    try {
                      if (fn.kind === 'explicit-y') {
                        const val = mathCore.evaluate(fn.expr, { x: hoverCoord.x, X: hoverCoord.x }, { angleUnit: angleMode });
                        displayVal = !isNaN(val) && isFinite(val) ? `y=${val.toFixed(2)}` : 'undef';
                      } else if (fn.kind === 'explicit-x') {
                        const val = mathCore.evaluate(fn.expr, { y: hoverCoord.y, Y: hoverCoord.y }, { angleUnit: angleMode });
                        displayVal = !isNaN(val) && isFinite(val) ? `x=${val.toFixed(2)}` : 'undef';
                      } else {
                        const residual = mathCore.evaluate(
                          fn.expr,
                          { x: hoverCoord.x, X: hoverCoord.x, y: hoverCoord.y, Y: hoverCoord.y },
                          { angleUnit: angleMode }
                        );
                        displayVal = Math.abs(residual) < 0.2 ? 'on curve' : `Δ=${residual.toFixed(1)}`;
                      }
                    } catch {
                      displayVal = 'undef';
                    }
                    return (
                      <span key={fn.id} className="text-slate-400 flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: fn.color }} />
                        <span className="text-slate-300">{displayVal}</span>
                      </span>
                    );
                  })}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-slate-400">
                <Move className="w-3 h-3 text-slate-500" />
                <span>Drag to pan · Scroll to zoom · Bounds: X[{xMin.toFixed(1)}, {xMax.toFixed(1)}] Y[{yMin.toFixed(1)}, {yMax.toFixed(1)}]</span>
              </div>
            )}
          </div>

          {/* Angle mode watermark badge */}
          <div className="absolute top-2.5 right-2.5 px-2 py-0.5 bg-slate-900/80 border border-slate-800 rounded text-[10px] font-mono text-slate-400 backdrop-blur-sm pointer-events-none">
            MODE: {angleMode.toUpperCase()}
          </div>
        </div>

        {/* Function Control Sidebar */}
        <div className="bg-slate-900 border-2 border-slate-800 rounded-xl p-3.5 flex flex-col gap-3 shadow-2xl overflow-y-auto">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-slate-200 font-semibold uppercase tracking-wider flex items-center gap-1.5">
              <Waves className="w-3.5 h-3.5 text-sky-400" />
              Plot Input
            </span>
            <span className="text-[10px] font-mono text-slate-400">
              {functions.filter((f) => f.visible).length} visible
            </span>
          </div>

          {/* Add Function / Geometric Equation Input */}
          <div className="space-y-1">
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newExpr}
                onChange={(e) => {
                  setNewExpr(e.target.value);
                  if (inputError) setInputError(null);
                }}
                onKeyDown={(e) => e.key === 'Enter' && handleAddFunction()}
                placeholder="e.g. tan(x), x^2 + y^2 = 25, 2x + 3y = 6"
                className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 focus:outline-none"
              />
              <button
                onClick={() => handleAddFunction()}
                className="px-3 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-mono font-bold shadow transition-colors flex items-center justify-center shrink-0"
                title="Plot Equation (Enter)"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            {inputError && (
              <div className="flex items-start gap-1 p-1.5 bg-rose-950/60 border border-rose-800/60 rounded text-[11px] font-mono text-rose-300">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-400 mt-0.5" />
                <span className="break-all">{inputError}</span>
              </div>
            )}
            <p className="text-[10px] text-slate-400 font-mono">
              Accepts: functions (sin x, tan x, cot x, sec x), lines (2x+3y=6, x=3), and conics (x²+y²=25, x²/16+y²/9=1, y²=4x)
            </p>
          </div>

          {/* Categorized Mathematical & Geometrical Presets */}
          <div className="space-y-1.5 border-t border-slate-800/80 pt-2">
            <div className="flex items-center gap-1 border-b border-slate-800 pb-1 overflow-x-auto">
              {PRESET_GROUPS.map((group, idx) => (
                <button
                  key={group.category}
                  onClick={() => setActivePresetTab(idx)}
                  className={`px-2 py-1 text-[10px] font-mono whitespace-nowrap rounded font-semibold transition-colors ${
                    activePresetTab === idx
                      ? 'bg-sky-500/20 text-sky-400 border border-sky-500/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {group.category.split(' ')[0]}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1 max-h-[140px] overflow-y-auto pr-0.5">
              {PRESET_GROUPS[activePresetTab].items.map((preset) => (
                <button
                  key={preset.expr}
                  onClick={() => handleAddFunction(preset.expr)}
                  title={preset.desc}
                  className="px-2 py-1 bg-slate-950 hover:bg-slate-800 text-slate-300 rounded text-[10px] font-mono border border-slate-800 text-left truncate transition-colors hover:border-slate-700"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Active Curves List */}
          <div className="space-y-1.5 flex-1 overflow-y-auto max-h-[190px] pr-1 border-t border-slate-800 pt-2">
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wide block mb-1">
              Active Graph Layers
            </span>
            {functions.map((fn) => (
              <div
                key={fn.id}
                className={`flex items-center justify-between p-2 rounded-lg text-xs font-mono border transition-colors ${
                  fn.visible
                    ? 'bg-slate-950 border-slate-800 text-slate-200'
                    : 'bg-slate-950/40 border-slate-900 text-slate-500'
                }`}
              >
                <div className="flex items-center gap-2 overflow-hidden flex-1 mr-2">
                  <div
                    className="w-2.5 h-2.5 rounded-full shrink-0 shadow-sm"
                    style={{ backgroundColor: fn.visible ? fn.color : '#475569' }}
                  />
                  <div className="truncate">
                    <span className="font-semibold block truncate text-[11px]">{fn.label}</span>
                    <span className="text-[9px] text-slate-500 uppercase tracking-wider block">
                      {fn.kind}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => toggleVisibility(fn.id)}
                    className="p-1 text-slate-400 hover:text-slate-200 transition-colors"
                    title={fn.visible ? 'Hide Curve' : 'Show Curve'}
                  >
                    {fn.visible ? <Eye className="w-3.5 h-3.5 text-sky-400" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={() => removeFunction(fn.id)}
                    className="p-1 text-slate-400 hover:text-rose-400 transition-colors"
                    title="Delete Curve"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Range Settings */}
          <div className="pt-2 border-t border-slate-800 space-y-1.5 text-xs font-mono shrink-0">
            <span className="text-slate-300 font-semibold block text-[10px] uppercase tracking-wider">
              Axis Limits
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="text-[9px] text-slate-400 block">X Min:</label>
                <input
                  type="number"
                  step="any"
                  value={xMin}
                  onChange={(e) => setXMin(parseFloat(e.target.value) || -10)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200 text-xs font-mono focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[9px] text-slate-400 block">X Max:</label>
                <input
                  type="number"
                  step="any"
                  value={xMax}
                  onChange={(e) => setXMax(parseFloat(e.target.value) || 10)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200 text-xs font-mono focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[9px] text-slate-400 block">Y Min:</label>
                <input
                  type="number"
                  step="any"
                  value={yMin}
                  onChange={(e) => setYMin(parseFloat(e.target.value) || -6)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200 text-xs font-mono focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[9px] text-slate-400 block">Y Max:</label>
                <input
                  type="number"
                  step="any"
                  value={yMax}
                  onChange={(e) => setYMax(parseFloat(e.target.value) || 6)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200 text-xs font-mono focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
