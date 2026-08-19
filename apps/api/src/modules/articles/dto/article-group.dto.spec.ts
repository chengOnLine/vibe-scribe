import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import {
  CreateArticleGroupDto,
  SetArticleGroupsDto,
  UpdateArticleGroupDto,
} from './article-group.dto'

describe('ArticleGroup DTOs', () => {
  it('CreateArticleGroupDto 接受合法 name + color', async () => {
    const dto = plainToInstance(CreateArticleGroupDto, { name: '选题储备', color: '#4d7c6f' })
    const errors = await validate(dto)
    expect(errors).toHaveLength(0)
  })

  it('CreateArticleGroupDto 拒绝空 name 与超长 name', async () => {
    const empty = plainToInstance(CreateArticleGroupDto, { name: '' })
    expect(await validate(empty)).toHaveLength(1)
    const long = plainToInstance(CreateArticleGroupDto, { name: 'x'.repeat(65) })
    expect(await validate(long)).toHaveLength(1)
  })

  it('UpdateArticleGroupDto 字段均可选，color 超长拒绝', async () => {
    const ok = plainToInstance(UpdateArticleGroupDto, { color: '#fff' })
    expect(await validate(ok)).toHaveLength(0)
    const bad = plainToInstance(UpdateArticleGroupDto, { color: 'x'.repeat(17) })
    expect(await validate(bad)).toHaveLength(1)
  })

  it('SetArticleGroupsDto 拒绝重复/非字符串 groupIds', async () => {
    const dup = plainToInstance(SetArticleGroupsDto, { groupIds: ['g-1', 'g-1'] })
    expect(await validate(dup)).toHaveLength(1)
    const nonString = plainToInstance(SetArticleGroupsDto, { groupIds: [1] })
    expect(await validate(nonString)).toHaveLength(1)
    const ok = plainToInstance(SetArticleGroupsDto, { groupIds: ['g-1'] })
    expect(await validate(ok)).toHaveLength(0)
  })
})
