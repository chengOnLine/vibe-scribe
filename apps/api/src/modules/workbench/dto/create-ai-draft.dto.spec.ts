import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { CreateAiDraftDto } from './create-ai-draft.dto'

describe('CreateAiDraftDto', () => {
  it('accepts an AI draft request with a recommendation source', async () => {
    const dto = plainToInstance(CreateAiDraftDto, {
      recommendationId: 'opp-1',
      styleId: 'style-1',
      modelId: 'model-1',
    })

    const errors = await validate(dto)

    expect(errors).toHaveLength(0)
  })

  it('requires a style and model', async () => {
    const dto = plainToInstance(CreateAiDraftDto, {
      recommendationId: 'opp-1',
      styleId: '',
      modelId: '',
    })

    const errors = await validate(dto)

    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['styleId', 'modelId']),
    )
  })
})
