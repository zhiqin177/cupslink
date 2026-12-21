import {join} from 'node:path'
import {accessSync} from 'node:fs'
import sherpa from 'sherpa-onnx-node'

export const modelPath=join(import.meta.dirname,'../.models/sensevoice-int8-20240717')
export function recognizer(){
  const model=join(modelPath,'model.int8.onnx'),tokens=join(modelPath,'tokens.txt')
  accessSync(model)
  accessSync(tokens)
  const engine=new sherpa.OfflineRecognizer({
    modelConfig:{tokens,senseVoice:{model,language:'zh',useInverseTextNormalization:1},provider:'cpu',numThreads:2,debug:0}
  })
  return (samples,sampleRate=16000)=>{
    const stream=engine.createStream()
    stream.acceptWaveform({samples,sampleRate})
    engine.decode(stream)
    return engine.getResult(stream)
  }
}
