const videoElement = document.querySelector('#camera-container');
const canvasElement = document.querySelector('#drawingCanvas');
const noDirectionIndicator = document.querySelector('#noDirection');
const directionInfo = document.querySelector('#directionInfo');
const mainSection = document.querySelector('#main');
const launchButton = document.querySelector('#launchButton');
const launcherSection = document.querySelector('#launcher');
const bodyElement = document.querySelector('body');

const screenDeviceContextFrame = {
    transform: () =>
        [   [ 1, 0, 0 ],
            [ 0, 1, 0 ],
            [ 0, 0, 1 ] ]
};

const screenCenteredContextFrame = {
    basedOn: screenDeviceContextFrame,
    transform: (tData) => 
        [   [ 1,  0, (tData.screenWidth + 1) / 2 ],
            [ 0, -1, (tData.screenHeight + 1) / 2 ],
            [ 0, 0, 1] ]
};

const constraints = {
    audio: false,
    video: { facingMode: "environment" }
};

const displayObj = (obj, el) => {
    el.innerHTML = '';
    
    for(let prop in obj) {
        const strong = document.createElement('strong');
        strong.textContent = `${prop}: `;

        const span = document.createElement('span');
        span.textContent = obj[prop];

        const para = document.createElement('p');
        para.append(strong, span);
        el.append(para);
    }
};

async function setup() {

    // We need to do this first, as the browser asking if you want to allow video
    // kicks you out of fullscreen.
    await attachCameraToVideoElement(constraints, videoElement, canvasElement);

    await bodyElement.requestFullscreen();
    const orientation = window.screen.orientation;
    const currentOrientation = orientation.type;
    try {
        await window.screen.orientation.lock(currentOrientation);
    }
    catch (error) {
        // We're probably on a device that doesn't support rotation, but maybe
        // we aren't allowed to lock.
        console.error(error);
    }

    mainSection.setAttribute('class', 'visible');
    launcherSection.setAttribute('class', 'hidden');

    document.addEventListener('fullscreenchange', (event) => {
        returnToLauncher(event);
    });
    
    window.addEventListener("deviceorientationabsolute", (event) => {
        renderOnOrientation(event);
    });

    renderOnOrientation( { alpha: 90, beta: 0, gamma: -90, absolute: true });
}

function returnToLauncher(event)
{
    if(document.fullscreenElement)
    {
        // We're entering fullscreen. I don't think we need to do anything.
        return;
    }
    
    videoElement.pause();
    videoElement.srcObject = null;
    mainSection.setAttribute('class', 'hidden');
    launcherSection.setAttribute('class', 'visible');
}

async function attachCameraToVideoElement(constraints, videoElement, canvasElement) {
    
    try {
        let stream = await navigator.mediaDevices.getUserMedia(constraints);
        videoElement.srcObject = stream;
        
        videoElement.onloadedmetadata = () => {
            var vWidth = videoElement.videoWidth;
            var vHeight = videoElement.videoHeight;

            var screenWidth = window.screen.width;
            var screenHeight = window.screen.height;

            var widthRatio = screenWidth / vWidth;
            var heightRatio = screenHeight / vHeight;

            var scaleDown = Math.min(widthRatio, heightRatio);
            var scaleUp = Math.max(widthRatio, heightRatio);
            var scale = scaleDown < 1 ? scaleDown : scaleUp;

            var newVideoWidth = vWidth * scale;
            var newVideoHeight = vHeight * scale;

            videoElement.style.width = newVideoWidth + "px";
            videoElement.style.height = newVideoHeight + "px";
            
            videoElement.play();

            canvasElement.width = newVideoWidth;
            canvasElement.height = newVideoHeight;
        }
    } catch (error) {
        console.log(error);
    };

}

const rodriguesRotation = (v, kVector, theta) => {
    const k = makeUnit(kVector);

    const cosTheta = Math.cos(theta);
    const sinTheta = Math.sin(theta);

    const v1 = scaleVector(cosTheta, v);
    const v2 = scaleVector(sinTheta, crossProduct(k, v));
    const v3 = scaleVector(dotProduct3d(k, v) * (1 - cosTheta), k);

    return sumVector(sumVector(v1, v2), v3); 
}

const sumVector = (v1, v2) => {
    return { x: v1.x + v2.x, y: v1.y + v2.y, z: v1.z + v2.z };
}

const scaleVector = (s, v) => {
    return { x: s * v.x, y: s * v.y, z: s * v.z };
}

const crossProduct = (v1, v2) => {
    const x = v1.y * v2.z - v1.z * v2.y;
    const y = v1.z * v2.x - v1.x * v2.z;
    const z = v1.x * v2.y - v1.y * v2.x;

    return { x, y, z };
}

const dotProduct3d = (v1, v2) => {
    // Todo: see if this can become dotProduct([v1.x, v1.y, v1.z], [v2.x, v2.y, v2.z]);
    return v1.x * v2.x + v1.y * v2.y + v1.z * v2.z;
}

function dotProduct(v1, v2) {
    const l1 = v1.length;
    const l2 = v2.length;
    if(l1 != l2) {
        return undefined;
    }

    return v1.map((val, i) => val * v2[i]).reduce((s, prod) => s + prod, 0);
}

const makeUnit = (v) => {
    const t = v.x * v.x + v.y * v.y + v.z * v.z;
    const d = Math.sqrt(t);

    return { x: v.x / d, y: v.y / d, z: v.z / d };
}

const toRadians = (degrees) => {
    return (degrees / 180) * Math.PI;
}

const toDegrees = (radians) => {
    return (radians / Math.PI) * 180;
}

function calculateCameraHeading(camX, camY, camZ) {
    const cameraCompassRawRad = Math.atan2(camY, camX);
    const camRad = cameraCompassRawRad >= 0 ? cameraCompassRawRad : cameraCompassRawRad + 2 * Math.PI;
    const rawCamera = toDegrees(camRad);

    const cameraHeading = 360 - (rawCamera - 90);
    return cameraHeading >= 360 ? cameraHeading - 360 : cameraHeading;
}

function calculateCameraElevation(camX, camY, camZ) {
    const cameraXYMagnitude = Math.sqrt(camX * camX + camY * camY);
    const camElevationRad = Math.atan2(camZ, cameraXYMagnitude);
    return toDegrees(camElevationRad);
}

function calculateCameraVectors(obj) {
    const phoneVectors = calculatePhoneVectorsRelativeToEarth(obj);

    const { x, y, z } = phoneVectors;

    const zX = z.x;
    const zY = z.y;
    const zZ = z.z;

    // We're assuming our camera is the negative of the z vector.
    // This isn't always a correct assumption.
    const camX = -zX;
    const camY = -zY;
    const camZ = -zZ;
    return { camX, camY, camZ };
}

function calculatePhoneVectorsRelativeToEarth(obj) {
    const { alpha, beta, gamma, absolute } = obj;

    const alphaRad = toRadians(alpha);
    const betaRad = toRadians(beta);
    const gammaRad = toRadians(gamma);

    // Earth coordinate frame
    // See https://developer.mozilla.org/en-US/docs/Web/API/Device_orientation_events/Orientation_and_motion_data_explained
    const east = { x: 1, y: 0, z: 0 };
    const north = { x: 0, y: 1, z: 0 };
    const vertical = { x: 0, y: 0, z: 1 };

    // These are the vectors after rotating the phone along the alpha value
    const xAlpha = rodriguesRotation(east, vertical, alphaRad);
    const yAlpha = rodriguesRotation(north, vertical, alphaRad);
    const zAlpha = vertical;

    // These are the vectors after rotating the phone along the beta value
    const xBeta = xAlpha;
    const yBeta = rodriguesRotation(yAlpha, xAlpha, betaRad);
    const zBeta = rodriguesRotation(zAlpha, xAlpha, betaRad);

    // These are the vectors after rotating the phone along the gamma value
    // This should represent the phone coordinate frame in the earth coordinate frame.
    const xGamma = rodriguesRotation(xBeta, yBeta, gammaRad);
    const yGamma = yBeta;
    const zGamma = rodriguesRotation(zBeta, yBeta, gammaRad);
    return { x: xGamma, y: yGamma, z: zGamma };
}

function renderOnOrientation(event) {
    noDirectionIndicator.setAttribute('class', 'hidden');
    directionInfo.setAttribute('class', 'visible');

    const orientationInfo = (({ alpha, beta, gamma, absolute }) => ({ alpha, beta, gamma, absolute }))(event);

    const cameraVectors = calculateCameraVectors(orientationInfo);
    const { camX, camY, camZ } = cameraVectors;
    const cameraHeading = calculateCameraHeading(camX, camY, camZ);
    const cameraElevation = calculateCameraElevation(camX, camY, camZ);
    orientationInfo.cameraHeading = cameraHeading;
    orientationInfo.cameraElevation = cameraElevation;

    displayObj(orientationInfo, directionInfo);

    var drawCtx = canvasElement.getContext('2d');
    var canvWidth = canvasElement.width;
    var canvHeight = canvasElement.height;
    
    var renderer = buildRenderer(drawCtx, canvWidth, canvHeight);
    var renderContext = renderer.getRenderContext();
    renderCrosshair(renderContext);
    renderer.draw();
    renderBox(drawCtx, canvWidth, canvHeight);
    
}

function renderBox(drawCtx, screenWidth, screenHeight) {
    const quarterX = screenWidth / 4;
    const quarterY = screenHeight / 4;

    drawCtx.strokeRect(quarterX, quarterY, 2 * quarterX, 2 * quarterY);
}

function renderCrosshair(renderContext) {
    const frame = screenCenteredContextFrame;
    const vTopTop = definePoint(frame, 0, 20);
    const vTopBottom = definePoint(frame, 0, 5);
    renderContext.drawLine(vTopTop, vTopBottom);

    
    var vBottomTop = definePoint(frame, 0, -5);
    var vBottomBotton = definePoint(frame, 0, -20);
    renderContext.drawLine(vBottomTop, vBottomBotton);

    var hLeftLeft = definePoint(frame, -20, 0);
    var hLeftRight = definePoint(frame, -5, 0);
    renderContext.drawLine(hLeftLeft, hLeftRight);

    var hRightLeft = definePoint(frame, 5, 0);
    var hRightRight = definePoint(frame, 20, 0);
    renderContext.drawLine(hRightLeft, hRightRight);
}

function buildRenderer(drawCtx, screenWidth, screenHeight) {
    const pointsToTransform = [];
    const transformedPoints = [];
    const operations = [];

    const transformData = { screenWidth, screenHeight };


    return {
        getRenderContext: () => ({
            drawLine: (p1, p2) => {
                const idx = pointsToTransform.length;
                operations.push({
                    operation: (ctx, p1, p2) => {
                        ctx.beginPath();
                        ctx.moveTo(p1.x, p1.y);
                        ctx.lineTo(p2.x, p2.y);
                        ctx.stroke();
                        //ctx.strokeRect(p1.x, p1.y, p2.x, p2.y);
                    },
                    params: [idx, idx + 1]
                });
                pointsToTransform.push(p1, p2);
            }
        }),
        draw: () => {
            // Matrix multiply each point to transform destination
            for(var i = 0; i < pointsToTransform.length; i++) {
                const p = pointsToTransform[i];
                const frame = p.contextFrame;
                var currFrame = frame;
                var currTransform = currFrame.transform(transformData);
                while(!!currFrame.basedOn) {
                    currFrame = currFrame.basedOn;
                    currTransform = matrixMultiply(currTransform, currFrame.transform(transformData));
                }
                const transform = currTransform;
                
                if(transform.length == 3) {
                    // 2d affine xform
                    const pVector = [ p.x, p.y, 1 ];
                    const tVec = matrixVectorProduct(transform, pVector);
                    const transformedPoint = definePoint(currFrame, tVec[0], tVec[1]);
                    transformedPoints[i] = transformedPoint;
                }
            }

            drawCtx.reset();
            drawCtx.strokeStyle = 'lightgreen';
            drawCtx.lineWidth = 3;
            operations.reduce((_, op) => {
                const params = op.params.map(pIdx => transformedPoints[pIdx]);
                op.operation(drawCtx, ...params);
            }, '');
        }
    };
}

function definePoint(contextFrame, x, y, z) {
    return {
        x: x,
        y: y,
        z: z,
        contextFrame: contextFrame
    };
}

function matrixMultiply(m1, m2) {
    var rows1 = m1.length;
    var rows2 = m2.length;

    if(rows1 == 0 || rows2 == 0)
    {
        return undefined;
    }

    cols1 = m1[0].length;
    cols2 = m2[0].length;
    if(cols1 == 0 || cols2 == 0)
    {
        return undefined;
    }

    if(cols1 != rows2)
    {
        return undefined;
    }

    const cm2 = columnify(m2);
    const productColumns = cm2.map(v => matrixVectorProduct(m1, v));

    return columnify(productColumns);
}

// Todo: Should this be renamed transpose?
function columnify(m) {
    const rows = m.length;
    if(rows == 0) {
        return undefined;
    }

    const cols = m[0].length;
    const allColumns = [];
    for(var j = 0; j < cols; j++) {
        const newCol = [];
        for(var i = 0; i < rows; i++) {
            newCol.push(m[i][j]);
        }
        allColumns.push(newCol);
    }

    return allColumns;
}

function matrixVectorProduct(m, v) {
    const rows = m.length;
    if(rows.length == 0) {
        return undefined;
    }

    return m.map(r => dotProduct(r, v)); 
}

launchButton.addEventListener('click', setup);
